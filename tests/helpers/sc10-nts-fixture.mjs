// No network or host-clock dependency. IANA documentation addresses, synthetic
// offsets, and one isolated Chrony 4.5 rawmeasurements stream per operator.
export function ntsFixture(family = 4) {
  const start = { mono: 50000, boot: 60000, wall: Date.UTC(2026, 11, 20, 13), captureMs: 0.008,
    resolutionMs: 0.001, bootId: '12345678-1234-4abc-8def-123456789abc', pid: 42, synced: true };
  const at = ms => ({ ...start, mono: start.mono + ms, boot: start.boot + ms, wall: start.wall + ms });
  function source(host, ip, ms, delay) {
    const capture = at(ms);
    delete capture.synced;
    const output = 'chronyd version 4.5 starting (+NTS +SECHASH)\nDisabled control of system clock\n' +
      'System clock wrong by 0.010000 seconds (ignored)\nchronyd exiting\n';
    const log = [1, 3, 5].map(second => `2026-12-20 13:00:0${second} ${ip} N 1 111 111 1111 6 6 0.00 ` +
      '1.000e-02 2.000e-01 4.000e-04 0.000e+00 0.000e+00 50505300 4B D K\n').join('');
    return { host, output, log, capture, logWallMs: capture.wall - delay };
  }
  const [ptb, netnod] = family === 6 ? ['2001:db8::1', '2001:db8:1::2'] : ['192.0.2.1', '198.51.100.1'];
  const sources = [source('ptbtime1.ptb.de', ptb, 5300, 5), source('nts.netnod.se', netnod, 5400, 10)];
  return { start, sources, anchor: at(6500) };
}
