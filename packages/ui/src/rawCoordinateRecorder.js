const handColumns = Array.from({ length: 2 }, (_, hand) => [
  `hand_${hand}_present`,
  ...Array.from({ length: 21 }, (_, point) => ['x', 'y', 'z'].map(axis => `hand_${hand}_${point}_${axis}`)).flat(),
]).flat();
export const rawCoordinateColumns = Object.freeze({
  hand: Object.freeze(['t_ms', ...handColumns]),
  pose: Object.freeze(['t_ms', ...handColumns, 'pose_present',
    ...['left_hip', 'right_hip', 'left_knee', 'right_knee'].flatMap(point => ['x', 'y', 'z'].map(axis => `${point}_${axis}`))]),
  tongue: Object.freeze(['t_ms', 'mouth_x', 'mouth_y', 'direction', 'confidence']),
  head: Object.freeze(['t_ms', 'yaw', 'pitch', 'roll', 'face_found']),
});
const maximumRows = 36000;
const maximumBytes = 20 * 1024 * 1024;
const numeric = value => typeof value === 'number' && Number.isFinite(value) ? value : '';
const xyz = points => Array.from({ length: 21 }, (_, index) => ['x', 'y', 'z'].map(axis => numeric(points?.[index]?.[axis]))).flat();
const hands = points => [0, 1].flatMap(index => [Number(points?.[index]?.length === 21), ...xyz(points?.[index])]);

export function CreateRawCoordinateRecorder(kinds) {
  const buffers = new Map(kinds.filter(kind => Object.hasOwn(rawCoordinateColumns, kind)).map(kind => [kind, {
    lines: [], bytes: rawCoordinateColumns[kind].join(',').length + 1, first: null, last: null, truncated: false,
  }]));
  const Record = (kind, message) => {
    const buffer = buffers.get(kind);
    const frame = message?.payload;
    if (!buffer || message?.type !== 'frame' || !Number.isFinite(frame?.timestamp) || frame.timestamp < 0) return;
    if (buffer.first === null) buffer.first = frame.timestamp;
    if (buffer.last !== null && frame.timestamp - buffer.last < 1000 / 30) return;
    const time = Math.round((frame.timestamp - buffer.first) * 1000) / 1000;
    if (!Number.isFinite(time)) return;
    if (buffer.lines.length >= maximumRows) { buffer.truncated = true; return; }
    let values;
    if (kind === 'hand') values = hands([frame.landmarks]);
    else if (kind === 'pose') values = [...hands(frame.hands), Number(frame.pose?.length === 4),
      ...Array.from({ length: 4 }, (_, index) => ['x', 'y', 'z'].map(axis => numeric(frame.pose?.[index]?.[axis]))).flat()];
    else if (kind === 'tongue') values = [numeric(frame.mouth?.x), numeric(frame.mouth?.y),
      frame.label === 'Rest' ? 0 : frame.label === 'Tongue_Left' ? -1 : frame.label === 'Tongue_Right' ? 1 : '', numeric(frame.confidence)];
    else values = [numeric(frame.yaw), numeric(frame.pitch), numeric(frame.roll), Number(frame.face === true)];
    const line = [time, ...values].join(',') + '\n';
    if (buffer.bytes + line.length > maximumBytes) { buffer.truncated = true; return; }
    buffer.lines.push(line);
    buffer.bytes += line.length;
    buffer.last = frame.timestamp;
  };
  const Files = () => [...buffers].filter(([, buffer]) => buffer.lines.length > 0).map(([kind, buffer]) => ({
    kind, csv: rawCoordinateColumns[kind].join(',') + '\n' + buffer.lines.join(''), rows: buffer.lines.length, truncated: buffer.truncated,
  }));
  const Reset = () => buffers.forEach((buffer, kind) => { buffer.lines = []; buffer.bytes = rawCoordinateColumns[kind].join(',').length + 1;
    buffer.first = null; buffer.last = null; buffer.truncated = false; });
  return { Record, Files, Reset };
}

// At this midpoint above Number.MAX_VALUE, binary64 rounds to infinity.
const overflowDigits = String(2n ** 1024n - 2n ** 970n);

function ScanCoordinateCell(csv, index, delimiter) {
  let code = csv.charCodeAt(index);
  if (code === delimiter) return index;
  if (code === 43 || code === 45) code = csv.charCodeAt(++index);
  let digits = 0;
  let significantDigits = 0;
  let decimalPlace = -1;
  let comparison = 0;
  while (true) {
    if (code >= 48 && code <= 57) {
      if (significantDigits > 0 || code !== 48) {
        if (comparison === 0 && significantDigits < overflowDigits.length) {
          comparison = code - overflowDigits.charCodeAt(significantDigits);
        }
        significantDigits++;
      }
      digits++;
    } else if (code === 46 && decimalPlace === -1) {
      decimalPlace = digits;
    } else {
      break;
    }
    code = csv.charCodeAt(++index);
  }
  if (digits === 0) return -1;

  let exponent = 0;
  if (code === 69 || code === 101) {
    code = csv.charCodeAt(++index);
    const negative = code === 45;
    if (negative || code === 43) code = csv.charCodeAt(++index);
    const start = index;
    while (code >= 48 && code <= 57) {
      exponent = exponent * 10 + (code - 48);
      code = csv.charCodeAt(++index);
    }
    if (index === start) return -1;
    if (negative) exponent = -exponent;
  }
  if (significantDigits > 0) {
    const fractionDigits = decimalPlace === -1 ? 0 : digits - decimalPlace;
    const integerDigits = significantDigits - fractionDigits + exponent;
    if (integerDigits > overflowDigits.length) return -1;
    if (integerDigits === overflowDigits.length && (comparison > 0
      || (comparison === 0 && significantDigits >= overflowDigits.length))) return -1;
  }
  return code === delimiter ? index : -1;
}

export function ValidateRawCoordinateCsv(kind, csv) {
  if (!Object.hasOwn(rawCoordinateColumns, kind) || typeof csv !== 'string') return null;
  const columns = rawCoordinateColumns[kind];
  const header = columns.join(',') + '\n';
  if (!csv.startsWith(header)) return null;
  let index = header.length;
  let rows = 0;
  let last = -Infinity;
  while (index < csv.length) {
    if (rows === maximumRows) return null;
    for (let column = 0; column < columns.length; column++) {
      const delimiter = column === columns.length - 1 ? 10 : 44;
      const end = ScanCoordinateCell(csv, index, delimiter);
      if (end === -1) return null;
      if (column === 0) {
        if (end === index) return null;
        const time = Number(csv.slice(index, end));
        if (time < 0 || (rows === 0 ? time !== 0 : time - last < 1000 / 30 - 0.001)) return null;
        last = time;
      }
      index = end + 1;
    }
    rows++;
  }
  return rows || null;
}
