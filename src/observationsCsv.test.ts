import { expect, it } from 'vitest';
import { analyzeShef } from './analyze';
import { observationsCsv } from './observationsCsv';

it('exports decoded timestamps, signed coordinates, precision, flags and correctly quoted text', () => {
  const { readings, findings } = analyzeShef(`.AR X4170835 20260715 ES DH12/HG -2.50E 'note, "revised"'/TA 0`);
  expect(findings).toEqual([]);
  expect(observationsCsv(readings)).toBe([
    'station,latitude,longitude,date,time,zone,utc,code,parameter,label,value,unit,qualifier,revised,duration,created,messageSource,comment',
    'X4170835,41.7,-83.5,2026-07-15,12:00,ES,2026-07-15T17:00:00.000Z,HG,HGIRZZZ,River stage,-2.50,ft,E,true,,,,"note, ""revised"""',
    'X4170835,41.7,-83.5,2026-07-15,12:00,ES,2026-07-15T17:00:00.000Z,TA,TAIRZZZ,Air temperature,0,°F,Z,true,,,,', '',
  ].join('\r\n'));
});

it('keeps missing distinct from zero, skips null slots and does not invent station locations', () => {
  const { readings, findings } = analyzeShef('.B TOP 19850305 Z HG/TA\nABC /0, DEF M/1\n.END');
  expect(findings).toEqual([]);
  const rows = observationsCsv(readings).trimEnd().split('\r\n').slice(1).map(line => line.split(','));
  expect(rows.map(r => [r[0], r[1], r[2], r[7], r[10], r[11], r[16]])).toEqual([
    ['ABC','','','TA','0','°F','TOP'], ['DEF','','','HG','Missing','','TOP'], ['DEF','','','TA','1','°F','TOP'],
  ]);
});

it('treats formula-like comments as text without changing signed measurements', () => {
  const { readings } = analyzeShef('.A ABC 20260101 Z HG +.5 "=1+1"');
  expect(observationsCsv(readings)).toContain(",+.5,ft,Z,false,,,,'=1+1\r\n");
  expect(readings[0]?.comment).toBe('=1+1');
});
