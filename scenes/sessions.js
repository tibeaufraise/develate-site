const metric = (value, label) => `<div class="dv-metric"><strong>${value}</strong><span>${label}</span></div>`;
const metrics = items => `<div class="dv-metrics" data-arrive>${items.map(item => metric(...item)).join('')}</div>`;
const card = (title, body) => `<section class="dv-session-card" data-arrive><h4>${title}</h4>${body}</section>`;
const rows = items => `<dl class="dv-session-rows">${items.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const bars = (items, unit = '') => `<ol class="dv-session-bars">${items.map(([label, value, width]) =>
  `<li><span>${label}</span><i style="--bar:${width}%" aria-hidden="true"></i><b>${value}${unit}</b></li>`).join('')}</ol>`;
const trace = (title, average, unit, calm = false) => card(title,
  `<p class="dv-line-value">${average} <span>${unit} average</span></p><svg viewBox="0 0 320 68" role="img" aria-label="Sample ${title.toLowerCase()} over the session"><path d="${calm ?
    'M0 46 L20 43 L40 47 L60 39 L80 42 L100 36 L120 38 L140 33 L160 38 L180 32 L200 36 L220 39 L240 35 L260 41 L280 40 L300 44 L320 42' :
    'M0 59 L15 54 L30 57 L45 39 L60 43 L75 29 L90 34 L105 22 L120 30 L135 18 L150 26 L165 13 L180 25 L195 18 L210 29 L225 14 L240 24 L255 18 L270 34 L285 26 L300 39 L320 49'}"/></svg><div class="dv-line-axis"><span>Start</span><span>Finish</span></div>`);

export function sessionContent(name) {
  if (name === 'Running' || name === 'Trail running') {
    const trail = name === 'Trail running';
    const splits = trail ? ['6:12', '6:38', '7:04', '6:26', '5:55'] : ['5:18', '5:12', '5:08', '5:02', '4:55'];
    return metrics([[ '5.00', 'km'], [trail ? '32:15' : '25:35', 'time'], [trail ? '6:27' : '5:07', '/ km']]) +
      card('Kilometre splits', bars(splits.map((pace, i) => [`${i + 1} km`, pace, [78, 83, 90, 81, 74][i]]))) + trace('Heart rate', trail ? 154 : 148, 'bpm');
  }
  if (name === 'Swimming') return metrics([['12', 'lengths'], ['300', 'metres'], ['2:00', '/ 100 m']]) +
    card('25 m pool · each length', bars(Array.from({ length: 12 }, (_, i) => [`${i + 1}`, `${[29, 30, 31, 30][i % 4]}s`, [75, 80, 85, 80][i % 4]]))) +
    card('Strokes', rows([['Style', 'Freestyle'], ['Average per length', '18'], ['Total time', '6:00']]));
  if (name === 'Cycling') return metrics([['24.8', 'km'], ['58:30', 'time'], ['25.4', 'km/h']]) +
    card('Elevation', rows([['Climb', '286 m'], ['Moving time', '58:30']])) + trace('Speed', '25.4', 'km/h');
  if (name === 'Gym') return metrics([['12', 'sets'], ['96', 'reps'], ['4,544', 'kg volume']]) +
    card('Squat', rows([['4 sets · 8 reps', '60 kg'], ['Rest between sets', '90 s']])) +
    card('Bench press', rows([['4 sets · 8 reps', '50 kg'], ['Rest between sets', '90 s']])) +
    card('Dumbbell row', rows([['4 sets · 8 reps / side', '2 × 16 kg'], ['Rest between sets', '60 s']]));
  if (name === 'Boxing' || name === 'Martial arts') return metrics([['6', 'rounds'], ['18:00', 'work'], ['5:00', 'rest']]) +
    card('Rounds', rows(Array.from({ length: 6 }, (_, i) => [`Round ${i + 1}`, `3:00 work${i < 5 ? ' · 1:00 rest' : ''}`]))) + trace('Heart rate', 156, 'bpm');
  if (name === 'Climbing') return metrics([['5', 'routes'], ['9', 'attempts'], ['42:00', 'time']]) +
    card('Your routes', rows([['6a · completed', '1 attempt'], ['6a+ · completed', '2 attempts'], ['6b · completed', '2 attempts'], ['6b+ · completed', '3 attempts'], ['6a · completed', '1 attempt']]));
  if (name === 'Yoga' || name === 'Dance') return metrics([[name === 'Yoga' ? '32:00' : '45:00', 'time'], [name === 'Yoga' ? '86' : '112', 'bpm average']]) +
    trace('Heart rate', name === 'Yoga' ? 86 : 112, 'bpm', true);
  if (['Football', 'Basketball', 'Tennis'].includes(name)) return metrics([['48:00', 'time played'], [name === 'Tennis' ? '64' : '28', name === 'Tennis' ? 'rallies' : 'sprints']]) +
    card('Heart rate zones', bars([['Easy', '8 min', 33], ['Steady', '16 min', 67], ['Tempo', '18 min', 75], ['Hard', '6 min', 25]])) + trace('Heart rate', 142, 'bpm');
  return metrics([['2,000', 'metres'], ['2:08', '/ 500 m'], ['26', 'strokes / min']]) +
    card('500 m splits', bars([['500 m', '2:12', 90], ['1,000 m', '2:09', 85], ['1,500 m', '2:07', 82], ['2,000 m', '2:04', 77]])) +
    card('Session', rows([['Time', '8:32'], ['Average stroke rate', '26 spm']]));
}
