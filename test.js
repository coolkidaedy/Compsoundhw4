
const TWINKLE_TWINKLE = {
    notes: [
      {pitch: 60, startTime: 0.0, endTime: 0.5},
      {pitch: 60, startTime: 0.5, endTime: 1.0},
      {pitch: 67, startTime: 1.0, endTime: 1.5},
      {pitch: 67, startTime: 1.5, endTime: 2.0},
      {pitch: 69, startTime: 2.0, endTime: 2.5},
      {pitch: 69, startTime: 2.5, endTime: 3.0},
      {pitch: 67, startTime: 3.0, endTime: 4.0},
      {pitch: 65, startTime: 4.0, endTime: 4.5},
      {pitch: 65, startTime: 4.5, endTime: 5.0},
      {pitch: 64, startTime: 5.0, endTime: 5.5},
      {pitch: 64, startTime: 5.5, endTime: 6.0},
      {pitch: 62, startTime: 6.0, endTime: 6.5},
      {pitch: 62, startTime: 6.5, endTime: 7.0},
      {pitch: 60, startTime: 7.0, endTime: 8.0},
    ],
    totalTime: 8
  };
  
  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function pitchName(p) { return NOTE_NAMES[p % 12] + (Math.floor(p / 12) - 1); }
  

  function toTokens(seq) {
    const tokens = [];
    for (const n of seq.notes) {
      const dur = Math.max(0.25, Math.round((n.endTime - n.startTime) * 4) / 4);
      tokens.push({ pitch: n.pitch, dur: dur });
    }
    return tokens;
  }
  
  function tokenKey(tok) { return tok.pitch + ':' + tok.dur; }
  function stateKey(arr) { return arr.map(tokenKey).join('|'); }
  function stateLabel(arr) {
    return arr.map(t => pitchName(t.pitch)).join('→');
  }
  
  function learnMarkov(tokenSeqs, order) {
    const transitions = new Map();
    const starts = [];
    for (const seq of tokenSeqs) {
      if (seq.length <= order) continue;
      starts.push(seq.slice(0, order));
      for (let i = 0; i <= seq.length - order - 1; i++) {
        const state = seq.slice(i, i + order);
        const next  = seq[i + order];
        const key   = stateKey(state);
        if (!transitions.has(key)) transitions.set(key, []);
        const nexts = transitions.get(key);
        const existing = nexts.find(e => tokenKey(e.token) === tokenKey(next));
        if (existing) existing.count++;
        else nexts.push({ token: next, count: 1, tokens: state });
      }
    }
    return { order, transitions, starts };
  }
  
  function sampleNext(chain, state) {
    const nexts = chain.transitions.get(stateKey(state));
    if (!nexts || nexts.length === 0) return null;
    const total = nexts.reduce((s, e) => s + e.count, 0);
    let r = Math.random() * total;
    for (const e of nexts) {
      r -= e.count;
      if (r <= 0) return e.token;
    }
    return nexts[nexts.length - 1].token;
  }

  function generate(chain, numNotes) {
    const starts = chain.starts;
    let state = starts[Math.floor(Math.random() * starts.length)].slice();
    const out = state.slice();
    const visitedStates = [stateKey(state)];
  
    while (out.length < numNotes) {
      const next = sampleNext(chain, state);
      if (next === null) {
        state = starts[Math.floor(Math.random() * starts.length)].slice();
        out.push(...state);
        for (let i = 0; i < state.length; i++) visitedStates.push(stateKey(state));
        continue;
      }
      out.push(next);
      state = out.slice(out.length - chain.order);
      visitedStates.push(stateKey(state));
    }
    return {
      tokens: out.slice(0, numNotes),
      states: visitedStates.slice(0, numNotes),
    };
  }
  
  
  let network = null;
  let nodesDS = null;
  let edgesDS = null;
  let edgeIdByPair = new Map(); 
  
  const NODE_COLOR = { background: '#e8f0fe', border: '#4a6fa5' };
  const NODE_COLOR_ACTIVE = { background: '#ffcc33', border: '#cc7a00' };
  const EDGE_COLOR = '#888';
  const EDGE_COLOR_ACTIVE = '#e6550d';
  
  function buildGraph(chain) {
    const nodes = [];
    const edges = [];
    edgeIdByPair = new Map();
  
    const seenNodes = new Set();
    const addNode = (key, label) => {
      if (seenNodes.has(key)) return;
      seenNodes.add(key);
      nodes.push({
        id: key,
        label: label,
        color: NODE_COLOR,
        font: { size: 16, face: 'monospace' },
        shape: 'ellipse',
      });
    };
  
    let edgeCounter = 0;
    for (const [fromKey, nexts] of chain.transitions.entries()) {
      
      const fromTokens = nexts[0].tokens;
      addNode(fromKey, stateLabel(fromTokens));
  
      const total = nexts.reduce((s, e) => s + e.count, 0);
      for (const e of nexts) {
        const toTokens = fromTokens.slice(1).concat([e.token]);
        const toKey = stateKey(toTokens);
        addNode(toKey, stateLabel(toTokens));
  
        const prob = e.count / total;
        const edgeId = 'e' + (edgeCounter++);
        edgeIdByPair.set(fromKey + '→' + toKey, edgeId);
        edges.push({
          id: edgeId,
          from: fromKey,
          to: toKey,
          arrows: 'to',
          width: 1 + prob * 5,
          color: { color: EDGE_COLOR, highlight: EDGE_COLOR_ACTIVE },
          label: prob.toFixed(2),
          font: { size: 10, color: '#555', align: 'middle' },
          smooth: { type: 'curvedCW', roundness: 0.15 },
        });
      }
    }
  
    nodesDS = new vis.DataSet(nodes);
    edgesDS = new vis.DataSet(edges);
  
    const container = document.getElementById('graph');
    const data = { nodes: nodesDS, edges: edgesDS };
    const options = {
      physics: {
        enabled: true,
        barnesHut: {
          gravitationalConstant: -3000,
          springLength: 120,
          springConstant: 0.04,
        },
        stabilization: { iterations: 200 },
      },
      interaction: { hover: true, dragNodes: true, zoomView: true },
      nodes: {
        borderWidth: 2,
        size: 20,
      },
    };
    if (network) network.destroy();
    network = new vis.Network(container, data, options);
  }

  let prevStateKey = null;
  let prevEdgeId = null;
  
  function highlightStep(fromKey, toKey) {
    if (prevStateKey && nodesDS.get(prevStateKey)) {
      nodesDS.update({ id: prevStateKey, color: NODE_COLOR, borderWidth: 2 });
    }
    if (prevEdgeId && edgesDS.get(prevEdgeId)) {
      edgesDS.update({
        id: prevEdgeId,
        color: { color: EDGE_COLOR, highlight: EDGE_COLOR_ACTIVE },
        width: edgesDS.get(prevEdgeId)._baseWidth || 1,
      });
    }
  

    if (toKey && nodesDS.get(toKey)) {
      nodesDS.update({ id: toKey, color: NODE_COLOR_ACTIVE, borderWidth: 4 });
      prevStateKey = toKey;
    }

    if (fromKey && toKey) {
      const eid = edgeIdByPair.get(fromKey + '→' + toKey);
      if (eid && edgesDS.get(eid)) {
        const curr = edgesDS.get(eid);
        if (!curr._baseWidth) curr._baseWidth = curr.width;
        edgesDS.update({
          id: eid,
          color: { color: EDGE_COLOR_ACTIVE, highlight: EDGE_COLOR_ACTIVE },
          width: Math.max(4, curr.width + 2),
        });
        prevEdgeId = eid;
      }
    }
  }
  
  function clearHighlights() {
    if (!nodesDS || !edgesDS) return;
    nodesDS.forEach(n => nodesDS.update({ id: n.id, color: NODE_COLOR, borderWidth: 2 }));
    edgesDS.forEach(e => {
      const baseW = e._baseWidth || e.width;
      edgesDS.update({
        id: e.id,
        color: { color: EDGE_COLOR, highlight: EDGE_COLOR_ACTIVE },
        width: baseW,
      });
    });
    prevStateKey = null;
    prevEdgeId = null;
  }
  

  let audioCtx, osc, gainNode, stopTimer = null;
  let highlightTimers = [];
  
  function midiToFreq(m) { return Math.pow(2, (m - 69) / 12) * 440; }
  
  function playTokens(tokens, states, bpm) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0;
    osc.connect(gainNode).connect(audioCtx.destination);
    osc.start();
  
    const secPerBeat = 60 / bpm;
    const offset = 0.1;
    let t = 0;
  
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      const start = t * secPerBeat + offset;
      const end   = (t + tok.dur) * secPerBeat + offset;
      osc.frequency.setTargetAtTime(midiToFreq(tok.pitch), start, 0.001);
      gainNode.gain.setTargetAtTime(0.3, start, 0.01);
      gainNode.gain.setTargetAtTime(0, end - 0.03, 0.01);
  
      const fromKey = i > 0 ? states[i - 1] : null;
      const toKey = states[i];
      const delayMs = start * 1000;
      highlightTimers.push(setTimeout(() => highlightStep(fromKey, toKey), delayMs));
  
      t += tok.dur;
    }
    const scheduledEnd = audioCtx.currentTime + t * secPerBeat + offset + 0.2;
    stopTimer = setTimeout(stopPlayback, (scheduledEnd - audioCtx.currentTime) * 1000);
  }
  
  function stopPlayback() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    highlightTimers.forEach(clearTimeout);
    highlightTimers = [];
    if (osc) { try { osc.stop(); } catch(e) {} osc = null; }
    if (audioCtx) { audioCtx.close(); audioCtx = null; }
    clearHighlights();
  }
  
  const $ = (id) => document.getElementById(id);
  const DEFAULT_BPM = 120;
  for (const id of ['order', 'length']) {
    $(id).addEventListener('input', () => $(id + 'Val').textContent = $(id).value);
  }
  
  $('play').addEventListener('click', () => {
    stopPlayback();
    const order = parseInt($('order').value, 10);
    const len   = parseInt($('length').value, 10);
  
    const tokens = toTokens(TWINKLE_TWINKLE);
    const chain  = learnMarkov([tokens], order);
    const numStates = chain.transitions.size;
    const avgBranch = numStates === 0 ? 0 :
      [...chain.transitions.values()].reduce((s, v) => s + v.length, 0) / numStates;
  
    const { tokens: generated, states } = generate(chain, len);
  
    $('log').textContent =
      `Learned ${order}-order chain with ${numStates} unique states and ` +
      `generates ${generated.length} notes.\n` +
      `Pitches: ${generated.map(t => t.pitch).join(' ')}`;
  
    buildGraph(chain);
    setTimeout(() => playTokens(generated, states, DEFAULT_BPM), 300);
  });
  
  $('stop').addEventListener('click', stopPlayback);