// Hand-edited: which Private Use Area codepoints were actually seen to render
// (or not) in each environment. Record only what someone checked on a real
// device -- never infer an entry from a font's coverage or from a vendor's
// codepoint registry. Public font-coverage data is kept separately in the
// generated data/pua_ios.js; reports here take precedence over it.
//
// reports: later entries override earlier ones for the same env + codepoint.
//   shown / hidden : arrays of [first, last] codepoint ranges
//   date           : when the result was reported (YYYY-MM-DD)
//   os / app       : version strings, or null if not recorded
window.UNICODE_PUA_ENV = {
  environments: [
    { id: 'ios-discord', label: 'iOS Discord' },
    { id: 'ios-x', label: 'iOS X' },
  ],
  reports: [
    {
      env: 'ios-discord',
      shown: [[0xF805, 0xF805]],
      hidden: [[0xF893, 0xF893]],
      date: '2026-12-01', os: null, app: null,
    },
    {
      env: 'ios-x',
      shown: [[0xF805, 0xF805]],
      hidden: [[0xF893, 0xF893]],
      date: '2026-12-01', os: null, app: null,
    },
  ],
};
