const LINE_COLORS = {
  '1': '#E3002A',
  '2': '#86B81C',
  '3': '#FCD600',
  '4': '#5A2B8D',
  '5': '#96499A',
  '6': '#F0087D',
  '7': '#EE782E',
  '8': '#01A2E2',
  '9': '#69C7F4',
  '10': '#C6AFD4',
  '11': '#871C2A',
  '12': '#007A61',
  '13': '#EB81B9',
  '14': '#818530',
  '15': '#DAC17D',
  '16': '#98D1C0',
  '17': '#B85A4E',
  '18': '#D0970A',
  Special21: '#008187',
  Special22: '#B5B5B6',
  Special23: '#99ADAC'
};

function formatLineLabel(key) {
  const special = {
    Special21: '磁浮',
    Special22: '浦江线',
    Special23: '机场联络线'
  };
  if (special[key]) return special[key];
  const num = parseInt(key, 10);
  return isNaN(num) ? String(key) : `${num}号线`;
}

function formatLineList(lines) {
  return lines.map(formatLineLabel).join(' · ');
}

module.exports = {
  LINE_COLORS,
  formatLineLabel,
  formatLineList
};
