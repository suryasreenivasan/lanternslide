// The colour mood of every road, applied to the finished picture: cool lifted shadows, warm lights.
// shade: added to the dark parts. light: multiplies the bright parts. pop: contrast. sat: colour strength.
export const GRADES = {
  yard: { shade: [.000, .012, .040], light: [1.08, 1.00, .90], pop: .34, sat: 1.12 },
  harbour: { shade: [.000, .018, .046], light: [1.09, 1.00, .88], pop: .40, sat: 1.12 },
  terrace: { shade: [.000, .026, .030], light: [1.08, 1.02, .88], pop: .36, sat: 1.16 },
  lake: { shade: [.022, .004, .040], light: [1.12, .99, .86], pop: .40, sat: 1.18 },
  cedar: { shade: [.000, .024, .030], light: [1.10, 1.00, .84], pop: .46, sat: 1.10 },
  mist: { shade: [.014, .030, .036], light: [1.06, 1.01, .92], pop: .28, sat: .96 },
  crown: { shade: [.000, .012, .050], light: [1.10, 1.00, .92], pop: .42, sat: 1.10 },
  rain: { shade: [.000, .020, .032], light: [1.12, 1.00, .84], pop: .48, sat: 1.04 },
  dragon: { shade: [.026, .000, .034], light: [1.14, .98, .82], pop: .48, sat: 1.20 },
  dawn: { shade: [.028, .006, .040], light: [1.10, .98, .88], pop: .36, sat: 1.14 },
};
