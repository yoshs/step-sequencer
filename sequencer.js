'use strict';

const instruments = [
  { name: 'キック', icon: 'kick', pitch: 148, endPitch: 46, decay: .43, level: .85 },
  { name: 'スネア', icon: 'snare', filter: 950, decay: .17, level: .65 },
  { name: 'ハイハット', icon: 'hat', filter: 6800, decay: .075, level: .50 },
  { name: 'タム', icon: 'tom', tunable: true, pitch: 255, endPitch: 95, decay: .22, level: .52 },
  { name: 'カウベル', icon: 'cowbell', frequencies: [540, 800], wave: 'square', bandpass: 2600, decay: .28, level: .50 },
  { name: '矩形波', icon: 'square', variablePitch: true, wave: 'square', decay: .20, level: .35 }
];
const initialPattern = [
  [true, false, false, false, true, false, false, false],
  [false, false, true, false, false, false, true, false],
  [true, true, true, true, true, true, true, true],
  [false, false, false, false, false, false, false, true]
];
const stepCount = 8;
const durationOptions = [
  { label: '1/2', multiplier: .5 },
  { label: 'ノーマル', multiplier: 1 },
  { label: '×2', multiplier: 2 },
  { label: '×4', multiplier: 4 }
];
const storageKey = 'eight-step-sequencer-v1';
const playButton = document.querySelector('#play');
const tempoInput = document.querySelector('#tempo');
const tempoValue = document.querySelector('#tempo-value');
const status = document.querySelector('#audio-status');
let saved;
try {
  saved = JSON.parse(localStorage.getItem(storageKey));
} catch {
  // Storage may be unavailable in restricted browsing environments.
}
let pattern = instruments.map((_, track) => Array.from({ length: stepCount }, (_, step) => {
  const value = saved?.pattern?.[track]?.[step];
  return typeof value === 'boolean' ? value : initialPattern[track]?.[step] ?? false;
}));
if (Number.isInteger(saved?.tempo) &&
    saved.tempo >= Number(tempoInput.min) && saved.tempo <= Number(tempoInput.max)) {
  tempoInput.value = saved.tempo;
}

const pitchMin = 36;
const pitchMax = 84;
const defaultPitch = 48;
const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

function isPitch(value) {
  return Number.isInteger(value) && value >= pitchMin && value <= pitchMax;
}

const legacyPitch = isPitch(saved?.pitch) ? saved.pitch : defaultPitch;
const pitches = Array.from({ length: stepCount }, (_, step) => {
  const note = saved?.pitches?.[step];
  return isPitch(note) ? note : legacyPitch;
});

const durations = instruments.map((_, track) => {
  const value = saved?.durations?.[track];
  return durationOptions.some(option => option.multiplier === value) ? value : 1;
});

const tomTunings = [
  { key: 'H', label: 'M', description: '中音', semitones: 10 },
  { key: 'L', label: 'L', description: '低音', semitones: 0 }
];
const savedTomTuning = saved?.tomTuning === 'M' ? 'L' : saved?.tomTuning;
let tomTuning = tomTunings.find(tuning => tuning.key === savedTomTuning) ?? tomTunings[0];

function createPreviewButton(icon, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'instrument-preview';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon.cloneNode(true));
  return button;
}

function createTomTuning(instrument, track, icon) {
  const group = document.createElement('span');
  group.className = 'tom-tuning';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'タムの音程と試聴');

  const buttons = tomTunings.map(tuning => {
    const button = createPreviewButton(icon, `タム ${tuning.label}（${tuning.description}）を選んで鳴らす`);
    button.setAttribute('data-tom-voice', tuning.label);
    button.setAttribute('aria-pressed', tuning === tomTuning);
    button.addEventListener('click', () => {
      if (tuning !== tomTuning) {
        tomTuning = tuning;
        buttons.forEach((option, index) => option.setAttribute('aria-pressed', tomTunings[index] === tomTuning));
        save();
      }
      return previewInstrument(instrument, track, tuning);
    });
    group.append(button);
    return button;
  });

  return group;
}

function createDurationControl(instrument, track) {
  const group = document.createElement('div');
  group.className = 'duration-control';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `${instrument.name}の音の長さ`);
  const buttons = durationOptions.map(({ label, multiplier }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-duration', multiplier);
    button.setAttribute('aria-label', `${instrument.name}の音価 ${label}`);
    button.setAttribute('aria-pressed', multiplier === durations[track]);
    button.addEventListener('click', () => {
      if (multiplier === durations[track]) return;
      durations[track] = multiplier;
      buttons.forEach((option, index) => {
        option.setAttribute('aria-pressed', multiplier === durationOptions[index].multiplier);
      });
      save();
    });
    group.append(button);
    return button;
  });
  return group;
}

function createPitchedStep(step, pad) {
  const cell = document.createElement('div');
  cell.className = 'pitched-step';
  const controls = document.querySelector('#pitch-control').content.cloneNode(true);
  const output = controls.querySelector('output');
  const increase = controls.querySelector('[data-change="1"]');
  const decrease = controls.querySelector('[data-change="-1"]');
  const stepLabel = `矩形波 ステップ ${step + 1}`;
  output.setAttribute('aria-label', `${stepLabel} の音程`);
  increase.setAttribute('aria-label', `${stepLabel} の音程を半音上げる`);
  decrease.setAttribute('aria-label', `${stepLabel} の音程を半音下げる`);

  function render() {
    const note = pitches[step];
    output.value = `${noteNames[note % 12]}${Math.floor(note / 12) - 1}`;
    increase.disabled = note === pitchMax;
    decrease.disabled = note === pitchMin;
  }

  function changePitch(change) {
    const note = pitches[step] + change;
    if (!isPitch(note)) return;
    pitches[step] = note;
    render();
    save();
  }

  increase.addEventListener('click', () => changePitch(1));
  decrease.addEventListener('click', () => changePitch(-1));
  render();
  cell.append(output, pad, controls.querySelector('.pitch-buttons'));
  return cell;
}

const instrumentIcons = document.querySelector('#instrument-icons').content;
const pads = instruments.map((instrument, track) => {
  const row = document.createElement('section');
  row.className = 'track';
  const name = document.createElement('h2');
  name.setAttribute('aria-label', instrument.name);
  const icon = instrumentIcons.querySelector(`[data-icon="${instrument.icon}"]`);
  if (instrument.tunable) {
    name.className = 'tom-heading';
    name.append(createTomTuning(instrument, track, icon));
  } else {
    const preview = createPreviewButton(icon, `${instrument.name}を試聴`);
    preview.addEventListener('click', () => previewInstrument(instrument, track));
    name.append(preview);
  }
  const steps = document.createElement('div');
  steps.className = instrument.variablePitch ? 'steps pitched-steps' : 'steps';
  const buttons = Array.from({ length: stepCount }, (_, step) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'step';
    button.textContent = step + 1;
    button.setAttribute('aria-label', `${instrument.name} ステップ ${step + 1}`);
    button.addEventListener('click', () => {
      const enabled = !pattern[track][step];
      pattern[track][step] = enabled;
      button.setAttribute('aria-pressed', enabled);
      save();
    });
    steps.append(instrument.variablePitch ? createPitchedStep(step, button) : button);
    return button;
  });
  const heading = document.createElement('div');
  heading.className = 'track-heading';
  heading.append(name, createDurationControl(instrument, track));
  if (instrument.variablePitch) {
    const hint = document.createElement('p');
    hint.className = 'pitch-hint';
    hint.textContent = '▲・▼で音程を半音ずつ調整';
    heading.append(hint);
  }
  row.append(heading, steps);
  document.querySelector('#tracks').append(row);
  return buttons;
});

function renderPattern() {
  pads.forEach((row, track) => row.forEach((button, step) =>
    button.setAttribute('aria-pressed', pattern[track][step])
  ));
}
function renderTempo() {
  tempoValue.value = `${tempoInput.value} BPM`;
  tempoInput.setAttribute('aria-valuetext', tempoValue.value);
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ pattern, tempo: Number(tempoInput.value), pitches, durations, tomTuning: tomTuning.key }));
  } catch {
    // Editing and playback still work without persistence.
  }
}
renderPattern();
renderTempo();
tempoInput.addEventListener('input', () => { renderTempo(); save(); });
document.querySelector('#clear').addEventListener('click', () => {
  pattern = instruments.map(() => Array(stepCount).fill(false));
  renderPattern();
  save();
});

let audio;
let gain;
let limiter;
let previewGain;
let timer;
let frame;
let nextTime;
let nextStep;
let playhead = -1;
let starting = false;
const upcoming = [];
let noise;

function createNoiseBuffer() {
  const longestDecay = Math.max(...instruments.filter(instrument => instrument.filter).map(instrument => instrument.decay));
  const maxMultiplier = durationOptions.at(-1).multiplier;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * longestDecay * maxMultiplier), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

async function prepareAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  audio ??= new AudioContextClass();
  if (audio.state !== 'running') await audio.resume();
  if (audio.state !== 'running') throw new Error('Audio unavailable');
  noise ??= createNoiseBuffer();
  if (!limiter) {
    limiter = audio.createDynamicsCompressor();
    limiter.connect(audio.destination);
  }
}

function createOutput(destination = limiter) {
  const output = audio.createGain();
  output.gain.value = .42;
  output.connect(destination);
  return output;
}

async function previewInstrument(instrument, track, tuning) {
  status.hidden = true;
  try {
    await prepareAudio();
    if (document.hidden) return;
    previewGain ??= createOutput();
    const step = Math.max(playhead, 0);
    strike(instrument, audio.currentTime + .005, pitches[step], durations[track], previewGain, tuning);
  } catch {
    status.textContent = '試聴を開始できませんでした。楽器のボタンをもう一度押してください。';
    status.hidden = false;
  }
}

function strike(instrument, time, note, duration, output, tuning = tomTuning) {
  const envelope = audio.createGain();
  const end = time + instrument.decay * duration;
  envelope.gain.setValueAtTime(.0001, time);
  envelope.gain.exponentialRampToValueAtTime(instrument.level, time + .003 * duration);
  envelope.gain.exponentialRampToValueAtTime(.0001, end);
  envelope.connect(output);

  const sources = [];
  let filter;
  if (instrument.filter) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    filter = audio.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = instrument.filter;
    source.connect(filter).connect(envelope);
    sources.push(source);
  } else {
    const tuningRatio = instrument.tunable ? 2 ** (tuning.semitones / 12) : 1;
    const pitch = instrument.variablePitch ? 440 * 2 ** ((note - 69) / 12) : instrument.pitch * tuningRatio;
    if (instrument.bandpass) {
      filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = instrument.bandpass;
      filter.Q.value = 1.6;
      filter.connect(envelope);
    }
    for (const frequency of instrument.frequencies ?? [pitch]) {
      const source = audio.createOscillator();
      source.type = instrument.wave ?? 'sine';
      source.frequency.setValueAtTime(frequency, time);
      if (instrument.endPitch) {
        source.frequency.exponentialRampToValueAtTime(instrument.endPitch * tuningRatio, time + .085 * duration);
      }
      source.connect(filter ?? envelope);
      sources.push(source);
    }
  }
  let remaining = sources.length;
  for (const source of sources) {
    source.onended = () => {
      source.disconnect();
      remaining -= 1;
      if (remaining === 0) {
        filter?.disconnect();
        envelope.disconnect();
      }
    };
    source.start(time);
    source.stop(end);
  }
}

function stepDuration(bpm) {
  return 60 / bpm / 2;
}

function schedule() {
  const now = audio.currentTime;
  const stepLength = stepDuration(Number(tempoInput.value));
  if (nextTime < now) {
    const missed = Math.ceil((now - nextTime) / stepLength);
    nextTime += missed * stepLength;
    nextStep = (nextStep + missed) % stepCount;
  }
  while (nextTime < now + .09) {
    instruments.forEach((instrument, track) => {
      if (pattern[track][nextStep]) strike(instrument, nextTime, pitches[nextStep], durations[track], gain);
    });
    upcoming.push({ time: nextTime, step: nextStep });
    nextTime += stepLength;
    nextStep = (nextStep + 1) % stepCount;
  }
}

function showStep(step) {
  if (step === playhead) return;
  for (const row of pads) {
    row[playhead]?.classList.remove('current');
    row[step]?.classList.add('current');
  }
  playhead = step;
}

function draw() {
  while (upcoming.length && upcoming[0].time <= audio.currentTime) {
    showStep(upcoming.shift().step);
  }
  frame = requestAnimationFrame(draw);
}

function stop() {
  if (timer === undefined) return;
  clearInterval(timer);
  timer = undefined;
  cancelAnimationFrame(frame);
  const previousGain = gain;
  previousGain.gain.setTargetAtTime(0, audio.currentTime, .005);
  setTimeout(() => previousGain.disconnect(), 35);
  upcoming.length = 0;
  showStep(-1);
  playButton.textContent = '▶ PLAY';
  playButton.classList.remove('running');
}

playButton.addEventListener('click', async () => {
  if (timer !== undefined) {
    stop();
    return;
  }
  if (starting) return;
  starting = true;
  status.hidden = true;
  try {
    await prepareAudio();
    if (document.hidden) return;
    gain = createOutput();
    nextStep = 0;
    nextTime = audio.currentTime + .045;
    schedule();
    timer = setInterval(schedule, 25);
    frame = requestAnimationFrame(draw);
    playButton.textContent = '■ STOP';
    playButton.classList.add('running');
  } catch {
    status.textContent = '音声を開始できませんでした。もう一度PLAYを押してください。';
    status.hidden = false;
  } finally {
    starting = false;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
window.addEventListener('pagehide', stop);


const exportButton = document.querySelector('#export-aac');
const exportLoops = document.querySelector('#export-loops');
const exportProgress = document.querySelector('#export-progress');
const exportStatus = document.querySelector('#export-status');
const downloadLink = document.querySelector('#export-download');
const aacMp4 = 'audio/mp4;codecs=mp4a.40.2';
let recording;
let downloadUrl;

function reportExport(message) {
  exportStatus.textContent = message;
  exportStatus.hidden = !message;
}

function resetExportControls() {
  exportButton.disabled = false;
  exportButton.textContent = 'AACで書き出す';
  exportLoops.disabled = false;
  exportProgress.hidden = true;
}

function stopRecording(job, message) {
  if (recording !== job || job.ending) return;
  clearInterval(job.timer);
  job.ending = true;
  job.cancelled = Boolean(message);
  exportButton.disabled = true;
  if (message) reportExport(message);
  else reportExport('ファイルを準備しています…');

  if (job.recorder.state !== 'inactive') job.recorder.stop();
}

// A recorder selected with generic MP4 can choose another codec. Check its audio sample entry.
async function containsAac(blob) {
  const data = new DataView(await blob.arrayBuffer());
  function hasSampleEntry(start, end) {
    for (let offset = start; offset + 8 <= end;) {
      let size = data.getUint32(offset);
      let header = 8;
      const type = data.getUint32(offset + 4);
      if (size === 0) size = end - offset;
      if (size === 1) {
        if (offset + 16 > end) return false;
        size = data.getUint32(offset + 8) * 2 ** 32 + data.getUint32(offset + 12);
        header = 16;
      }
      if (!Number.isSafeInteger(size) || size < header || offset + size > end) return false;
      const content = offset + header;
      const next = offset + size;
      if (type === 0x73747364 && content + 8 <= next) {
        if (hasSampleEntry(content + 8, next)) return true;
      } else if ([0x6d6f6f76, 0x7472616b, 0x6d646961, 0x6d696e66, 0x7374626c].includes(type)) {
        if (hasSampleEntry(content, next)) return true;
      } else if (type === 0x6d703461) {
        return true;
      }
      offset = next;
    }
    return false;
  }
  return hasSampleEntry(0, data.byteLength);
}

async function finishRecording(job) {
  clearInterval(job.timer);
  job.output.disconnect();
  job.destination.stream.getTracks().forEach(track => track.stop());
  if (recording !== job) return;

  try {
    if (job.cancelled) return;
    if (!job.ending) {
      reportExport('録音が途中で終了したため、ファイルを保存できませんでした。');
      return;
    }
    const blob = new Blob(job.chunks, { type: 'audio/mp4' });
    if (!blob.size || (job.checkCodec && !(await containsAac(blob)))) {
      reportExport('AACの音声ファイルを作成できませんでした。');
      return;
    }

    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = URL.createObjectURL(blob);
    downloadLink.href = downloadUrl;
    downloadLink.download = `step-sequencer-${job.bpm}bpm-${job.loops}loops.m4a`;
    downloadLink.hidden = false;
    reportExport(`${job.loops}ループの書き出しが完了しました。`);
  } catch {
    reportExport('音声ファイルの準備に失敗しました。');
  } finally {
    recording = undefined;
    resetExportControls();
  }
}

function scheduleRecording(job) {
  const stepLength = stepDuration(job.bpm);
  const steps = job.loops * stepCount;
  // Allow a short lead-in before the first strike.
  const start = audio.currentTime + .035;
  const end = start + steps * stepLength;
  job.output.gain.setValueAtTime(.42, end - .012);
  job.output.gain.linearRampToValueAtTime(0, end);
  for (let index = 0; index < steps; index += 1) {
    const step = index % stepCount;
    instruments.forEach((instrument, track) => {
      if (job.pattern[track][step]) {
        strike(instrument, start + index * stepLength, job.pitches[step],
          job.durations[track], job.output, job.tuning);
      }
    });
  }

  exportProgress.value = 0;
  exportProgress.hidden = false;
  reportExport(`${job.loops}ループを書き出しています…`);
  job.timer = setInterval(() => {
    if (audio.state !== 'running') {
      stopRecording(job, '音声が中断されたため、書き出しを中止しました。');
      return;
    }
    exportProgress.value = Math.max(0, Math.min(1, (audio.currentTime - start) / (end - start)));
    if (audio.currentTime >= end) stopRecording(job);
  }, 25);
}

exportButton.addEventListener('click', async () => {
  if (recording) {
    stopRecording(recording, '書き出しを中止しました。');
    return;
  }

  exportButton.disabled = true;
  exportLoops.disabled = true;
  const Recorder = window.MediaRecorder;
  const mimeType = [aacMp4, 'audio/mp4'].find(type => Recorder?.isTypeSupported?.(type));
  if (!mimeType) {
    reportExport('このブラウザーではAACで書き出せません。');
    resetExportControls();
    return;
  }

  const bpm = Number(tempoInput.value);
  const loops = Number(exportLoops.value);
  const savedPattern = pattern.map(row => [...row]);
  const savedPitches = [...pitches];
  const savedDurations = [...durations];
  const savedTuning = tomTuning;
  let job;
  let destination;
  let output;

  try {
    reportExport('書き出しを準備しています…');
    await prepareAudio();
    if (document.hidden) throw new Error('Page hidden');
    destination = audio.createMediaStreamDestination();
    const compressor = audio.createDynamicsCompressor();
    compressor.connect(destination);
    output = createOutput(compressor);
    const recorder = new Recorder(destination.stream, { mimeType, audioBitsPerSecond: 128000 });
    job = {
      recorder, destination, output, bpm, loops, chunks: [], checkCodec: mimeType !== aacMp4,
      pattern: savedPattern, pitches: savedPitches, durations: savedDurations, tuning: savedTuning
    };
    recording = job;

    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) job.chunks.push(event.data);
    });
    recorder.addEventListener('error', () => {
      stopRecording(job, 'AACの録音中にエラーが起きました。');
    });
    recorder.addEventListener('stop', () => finishRecording(job), { once: true });
    recorder.addEventListener('start', () => {
      if (recording !== job || job.ending) return;
      try {
        if (document.hidden) {
          stopRecording(job, '画面を離れたため、書き出しを中止しました。');
          return;
        }
        scheduleRecording(job);
      } catch {
        stopRecording(job, '録音用のループを準備できませんでした。');
      }
    }, { once: true });
    recorder.start();
    exportButton.textContent = '中止';
    exportButton.disabled = false;
  } catch {
    const message = 'AACの録音を開始できませんでした。';
    if (job?.recorder.state === 'recording') {
      stopRecording(job, message);
      return;
    }
    output?.disconnect();
    destination?.stream.getTracks().forEach(track => track.stop());
    recording = undefined;
    reportExport(message);
    resetExportControls();
  }
});

function cancelExportWhenHidden() {
  if (recording?.recorder.state === 'recording') {
    stopRecording(recording, '画面を離れたため、書き出しを中止しました。');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelExportWhenHidden();
});
window.addEventListener('pagehide', cancelExportWhenHidden);
