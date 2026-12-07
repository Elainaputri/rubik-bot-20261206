// Rubik solver for make.fun rubiks-cube-solver-01. Cubie model and two-phase
// tables/search derive from make.fun's MIT baseline (cubejs 1.3.2); see NOTICE.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// The 3x3x3 cube of rubiks-cube-solver-01: make.fun's cubie model, ported from cubejs 1.3.2's src/cube.coffee (MIT,
// "Copyright (c) 2013-2017 Petri Lehtinen <petri@digip.org>", "Copyright (c) 2018 Ludovic Fernandez"), the face turns
// only. Pure: it reads nothing but its arguments. The generator, the checker and the kit's solvers share it.
//
// The facelet string (cube.txt) is Kociemba's: 54 letters, the faces in the order U, R, F, D, L, B, nine facelets
// each, read row by row as the face is seen from outside the cube with U up for R, F, L and B, F at the bottom of U's
// picture and F at the top of D's. Each letter names the face whose centre colour the facelet has, so the solved cube
// is UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB. The net, facelet numbers 1 to 9 a face:
//
//              U1 U2 U3
//              U4 U5 U6
//              U7 U8 U9
//    L1 L2 L3  F1 F2 F3  R1 R2 R3  B1 B2 B3
//    L4 L5 L6  F4 F5 F6  R4 R5 R6  B4 B5 B6
//    L7 L8 L9  F7 F8 F9  R7 R8 R9  B7 B8 B9
//              D1 D2 D3
//              D4 D5 D6
//              D7 D8 D9
//
// A move is a face letter (U, R, F, D, L or B) for a clockwise quarter turn of that face as seen looking at it, the
// letter and 2 for a half turn, or the letter and ' for a counter-clockwise quarter turn: the half-turn metric, each
// counting as one move. The centres never move.

const FACES = 'URFDLB';

// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB and edges UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR, numbered so.
const [URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB] = [0, 1, 2, 3, 4, 5, 6, 7];
const [UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/** The six face turns as cubie permutations and orientation changes (cubejs's Cube.moves, U R F D L B). */
const BASIC = Object.freeze([
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

/** A cube in cubie form: cp, co (8 corners), ep, eo (12 edges). */
class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cube(this);
  }

  /** This cube times `m` (a BASIC turn or any cube), restricted to the corners. */
  cornerMultiply(m) {
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  /** This cube times `m`, restricted to the edges. */
  edgeMultiply(m) {
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  /** Applies move number `m` (face x 3 + power: power 0 a quarter turn, 1 a half, 2 a counter-quarter). */
  turn(m) {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }

  /** Applies a list of move numbers. */
  apply(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The facelet string (the header). */
  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }

  /** The cube a facelet string names (the header), or null when it names none a cube can be in. */
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

/** The name of move number m: U, U2, U', R, ... */
const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** A move string (moves separated by white space) as move numbers, or null when a token is no move. */
function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// make.fun's two-phase solver for rubiks-cube-solver-01: Herbert Kociemba's algorithm as cubejs 1.3.2 implements it
// (src/solve.coffee: its coordinates, move tables, pruning tables and move restrictions; MIT, "Copyright (c)
// 2013-2017 Petri Lehtinen <petri@digip.org>", "Copyright (c) 2018 Ludovic Fernandez"), ported to an ES module on
// typed arrays, with one change of driver: solve() keeps searching after its first solution for shorter ones, as
// Kociemba's own Cube Explorer does, until a node budget is spent. Deterministic: it counts nodes, never the clock.
//
//   initTables()                                     builds the tables once (about a second)
//   solve(cube, {maxLength, nodes, first})           {moves, nodes}: the shortest solution it found within maxLength
//                                                    moves and `nodes` search nodes; with `first`, the first one



// ---------------------------------------------------------------- coordinates (cubejs's Include)

const Cnk = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const rotateLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotateRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

/** cubejs's permutationIndex: {get(cube), set(cube, index)} for the cubies start..end of the corners or the edges. */
function permutationIndex(corners, start, end, fromEnd = false) {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array(maxOur + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= maxOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotateRight(our, 0, j);
          k--;
        }
      }
      let x = maxOur;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) {
          const c = Cnk(maxAll - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[maxOur - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = maxAll; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[name];
      for (let i = 0; i <= maxOur; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(maxAll - j, x + 1);
            our[maxOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = maxOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotateLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube, twist) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = twist % 3;
        twist = (twist / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube, flip) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = flip % 2;
        flip = (flip / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permutationIndex(true, 0, 5),
  URtoUL: permutationIndex(false, 0, 2),
  UBtoDF: permutationIndex(false, 3, 5),
  URtoDF: permutationIndex(false, 0, 5),
  FRtoBR: permutationIndex(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ---------------------------------------------------------------- tables (cubejs's moveTables and pruningTables)

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;
const N_PARITY = 2;

const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

/** The moves allowed after a move of face f (no face twice running, opposite faces only in the order U D, R L, F B). */
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

const T = {};

function moveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) {
          table[j] = depth + 1;
          done++;
        }
      }
    }
  }
  return table;
}

/** Builds every table once. */
function initTables() {
  if (T.ready) return;
  T.twist = moveTable(true, 'twist', N_TWIST);
  T.flip = moveTable(false, 'flip', N_FLIP);
  T.FRtoBR = moveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = moveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = moveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = moveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = moveTable(false, 'UBtoDF', N_UBtoDF);
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let v = 0;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            v = -1;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = v === -1 ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE1 * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE1;
    const twist = (i / N_SLICE1) | 0;
    return T.twist[twist * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = pruningTable(N_SLICE1 * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE1;
    const flip = (i / N_SLICE1) | 0;
    return T.flip[flip * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = ((i / 2 / N_SLICE2) | 0);
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = ((i / 2 / N_SLICE2) | 0);
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceMove = new Uint16Array(N_SLICE1 * 18);
  for (let sl = 0; sl < N_SLICE1; sl++) for (let m = 0; m < 18; m++)
    T.sliceMove[sl * 18 + m] = T.FRtoBR[sl * 24 * 18 + m] / 24 | 0;
  // Joint orientation projection: BFS from solved under the 18 HTM moves.
  // 4,478,976 distance bytes plus a temporary 17,915,904-byte queue.
  {
    const size = N_TWIST * N_FLIP;
    const distances = new Uint8Array(size).fill(255);
    const queue = new Uint32Array(size);
    let head = 0, tail = 1;
    distances[0] = 0;
    queue[0] = 0;
    while (head < tail) {
      const state = queue[head++];
      const twistOffset = ((state / N_FLIP) | 0) * 18;
      const flipOffset = (state % N_FLIP) * 18;
      const distance = distances[state] + 1;
      for (let m = 0; m < 18; m++) {
        const next = T.twist[twistOffset + m] * N_FLIP + T.flip[flipOffset + m];
        if (distances[next] === 255) {
          distances[next] = distance;
          queue[tail++] = next;
        }
      }
    }
    if (tail !== size) throw new Error('twist/flip BFS did not reach every orientation');
    T.twistFlip = distances;
  }
  T.ready = true;
}

// ---------------------------------------------------------------- the search

/**
 * The shortest solution of `cube` the search finds: phase 1 by iterative deepening to the subgroup <U, D, R2, F2, L2,
 * B2>, then for each phase-1 solution phase 2 inside the moves left. With `first` it stops at its first solution (as
 * cubejs's solve does); otherwise it goes on for shorter ones until `nodes` are spent. {moves, nodes}; moves null when
 * none fits maxLength.
 */
function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) => Math.max(T.sliceFlip[N_SLICE1 * flip + slice], T.sliceTwist[N_SLICE1 * twist + slice], T.twistFlip[twist * N_FLIP + flip]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity], T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity]);

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      frtobr = T.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}


const FACES_TEXT = 'URFDLB';
const MOVE_TEXT = Array.from({ length: 18 }, (_, m) => moveName(m));
function permutationParity(a) {
  let p = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) p ^= 1;
  return p;
}
function parseCube(facelets) {
  if (typeof facelets !== 'string' || !/^[URFDLB]{54}$/.test(facelets)) throw new Error('cube.txt must be 54 URFDLB facelets');
  for (const face of FACES_TEXT) if ([...facelets].filter((c) => c === face).length !== 9) throw new Error('each face colour must occur nine times');
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error('cube.txt names no legal cube');
  let co = 0, eo = 0;
  for (const v of cube.co) co += v;
  for (const v of cube.eo) eo += v;
  if (co % 3 !== 0 || eo % 2 !== 0 || permutationParity(cube.cp) !== permutationParity(cube.ep)) throw new Error('cube violates cubie orientation or parity constraints');
  return cube;
}
function inverseMove(m) { return (m / 3 | 0) * 3 + (2 - m % 3); }
function inverseMoves(moves) { const out = new Array(moves.length); for (let i = 0; i < moves.length; i++) out[i] = inverseMove(moves[moves.length - 1 - i]); return out; }
function apply(cube, moves) { return cube.clone().apply(moves); }
function inverse(cube) {
  const out = new Cube();
  for (let i = 0; i < 8; i++) { const piece = cube.cp[i]; out.cp[piece] = i; out.co[piece] = (3 - cube.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const piece = cube.ep[i]; out.ep[piece] = i; out.eo[piece] = cube.eo[i]; }
  return out;
}
function compose(a, b) { return a.clone().cornerMultiply(b).edgeMultiply(b); }
function solvedCube() { return new Cube(); }
function verify(cube, moves) { return cube.clone().apply(moves).isSolved(); }
function seeded(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; }; }
const FACE_VECTORS = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
function faceletGeometry() {
  const out = [];
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    let p, n = FACE_VECTORS[f];
    if (f === 0) p = [c-1,1,r-1];
    else if (f === 1) p = [1,1-r,1-c];
    else if (f === 2) p = [c-1,1-r,1];
    else if (f === 3) p = [c-1,-1,1-r];
    else if (f === 4) p = [-1,1-r,c-1];
    else p = [1-c,1-r,-1];
    out.push({ p, n });
  }
  return out;
}
const FACELET_GEOMETRY = faceletGeometry();
function rotateVector(v, axis) {
  const [x,y,z] = v;
  if (axis === 'x-') return [x,z,-y];
  if (axis === 'z+') return [-y,x,z];
  return v;
}
function makeOrientation(axis) {
  const keyToIndex = new Map(FACELET_GEOMETRY.map((g,i) => [g.p.join(',') + ':' + g.n.join(','), i]));
  const faceMap = new Array(6), faceReverse = new Array(6);
  for (let f = 0; f < 6; f++) {
    const n = rotateVector(FACE_VECTORS[f], axis);
    faceMap[f] = FACE_VECTORS.findIndex((v) => v.every((x,i) => x === n[i]));
    faceReverse[faceMap[f]] = f;
  }
  const indexMap = FACELET_GEOMETRY.map((g) => keyToIndex.get(rotateVector(g.p,axis).join(',') + ':' + rotateVector(g.n,axis).join(',')));
  if (indexMap.some((x) => x === undefined)) throw new Error('invalid facelet rotation');
  return { faceMap, faceReverse, indexMap };
}
const ORIENTATIONS = [makeOrientation('identity'), makeOrientation('x-'), makeOrientation('z+')];
function orientFacelets(facelets, orientation) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[orientation.indexMap[i]] = FACES_TEXT[orientation.faceMap[FACES_TEXT.indexOf(facelets[i])]];
  return out.join('');
}
function mapMoveFace(move, map) { return map[move / 3 | 0] * 3 + move % 3; }
function orientationChecks() {
  for (let oi = 0; oi < ORIENTATIONS.length; oi++) {
    const o = ORIENTATIONS[oi];
    const c = apply(solvedCube(), [0,4,8,10,14,16,3,6]);
    const oriented = parseCube(orientFacelets(c.toFacelets(), o));
    const mapped = [0,4,8,10,14,16,3,6].map((m) => mapMoveFace(m, o.faceMap));
    if (oriented.toFacelets() !== apply(solvedCube(), mapped).toFacelets()) throw new Error('orientation move mapping failed: ' + oi);
  }
}
// Resumable DFS: typed stacks retain each view between fixed node slices.
function* searchView(cube, shared) {
  const flip = new Int32Array(64), twist = new Int32Array(64), slice = new Int32Array(64);
  const next = new Int8Array(64);
  const path = new Int8Array(64);
  const ep2 = new Int32Array(64), cp2 = new Int32Array(64), fr2 = new Int32Array(64);
  const pa2 = new Int32Array(64), next2 = new Int8Array(64);
  flip[0] = COORD.flip.get(cube); twist[0] = COORD.twist.get(cube);
  const fr0 = COORD.FRtoBR.get(cube); slice[0] = fr0 / 24 | 0;
  const cp0 = COORD.URFtoDLF.get(cube), pa0 = cornerParity(cube);
  const ul0 = COORD.URtoUL.get(cube), ub0 = COORD.UBtoDF.get(cube);
  const mtFlip = T.flip, mtTwist = T.twist, mtSlice = T.sliceMove;
  const mtCP = T.URFtoDLF, mtEP = T.URtoDF, mtFR = T.FRtoBR;
  const mtUL = T.URtoUL, mtUB = T.UBtoDF;
  const prFlip = T.sliceFlip, prTwist = T.sliceTwist, prOrientation = T.twistFlip;
  const prEP = T.sliceURtoDFParity, prCP = T.sliceURFtoDLFParity;
  let inSlice = 0;
  for (let d1 = Math.max(prFlip[flip[0] * N_SLICE1 + slice[0]], prTwist[twist[0] * N_SLICE1 + slice[0]], prOrientation[twist[0] * N_FLIP + flip[0]]); d1 < shared.length; d1++) {
    let d = 0; next[0] = -1;
    while (d >= 0) {
      if (d1 >= shared.length) break;
      if (next[d] === -1) {
        shared.nodes++;
        if (++inSlice === NODE_SLICE) { inSlice = 0; yield null; }
        if (d1 >= shared.length) break;
        if (Math.max(prFlip[flip[d] * N_SLICE1 + slice[d]], prTwist[twist[d] * N_SLICE1 + slice[d]], prOrientation[twist[d] * N_FLIP + flip[d]]) > d1 - d) { d--; continue; }
        if (d === d1) {
          if (d === 0 || !IN_MOVES2[path[d-1]]) {
            // Phase-2 coordinates are needed only at a phase-1 leaf. Replaying
            // this short path preserves the identical traversal and node charges.
            let cpv = cp0, frv = fr0, pav = pa0, ulv = ul0, ubv = ub0;
            for (let i = 0; i < d; i++) {
              const m = path[i];
              cpv = mtCP[cpv * 18 + m]; frv = mtFR[frv * 18 + m];
              pav = PARITY_MOVE[pav][m];
              ulv = mtUL[ulv * 18 + m]; ubv = mtUB[ubv * 18 + m];
            }
            ep2[0] = T.merge[ulv * 336 + ubv];
            cp2[0] = cpv; fr2[0] = frv; pa2[0] = pav;
            phase2Depths: for (let limit = Math.max(prEP[(N_SLICE2 * ep2[0] + fr2[0]) * 2 + pa2[0]], prCP[(N_SLICE2 * cp2[0] + fr2[0]) * 2 + pa2[0]]); d1 + limit < shared.length; limit++) {
              let p = 0; next2[0] = -1;
              while (p >= 0) {
                if (d1 + limit >= shared.length) break phase2Depths;
                if (next2[p] === -1) {
                  shared.nodes++;
                  if (++inSlice === NODE_SLICE) { inSlice = 0; yield null; }
                  if (d1 + limit >= shared.length) break phase2Depths;
                  const h = Math.max(prEP[(N_SLICE2 * ep2[p] + fr2[p]) * 2 + pa2[p]], prCP[(N_SLICE2 * cp2[p] + fr2[p]) * 2 + pa2[p]]);
                  if (h > limit - p) { p--; continue; }
                  if (p === limit) {
                    yield Array.from(path.subarray(0, d1 + limit));
                    break phase2Depths;
                  }
                  next2[p] = 0;
                }
                const last = d1 + p === 0 ? 6 : path[d1 + p - 1] / 3 | 0;
                const list = NEXT2[last];
                if (next2[p] >= list.length) { p--; continue; }
                const m = list[next2[p]++]; path[d1+p] = m;
                ep2[p+1] = mtEP[ep2[p]*18+m]; cp2[p+1] = mtCP[cp2[p]*18+m];
                fr2[p+1] = mtFR[fr2[p]*18+m]; pa2[p+1] = PARITY_MOVE[pa2[p]][m];
                next2[++p] = -1;
              }
            }
          }
          d--; continue;
        }
        next[d] = 0;
      }
      const last = d === 0 ? 6 : path[d-1] / 3 | 0;
      const list = NEXT1[last];
      if (next[d] >= list.length) { d--; continue; }
      const m = list[next[d]++]; path[d] = m;
      flip[d+1] = mtFlip[flip[d]*18+m]; twist[d+1] = mtTwist[twist[d]*18+m];
      slice[d+1] = mtSlice[slice[d]*18+m];
      next[++d] = -1;
    }
  }
}
const INITIAL_NODE_BUDGET = 5000000;
const FALLBACK_NODE_BUDGET = 50000000;
const NODE_SLICE = 4096;
const NODE_BUDGET = 6000000;
let LAST_SEARCH_NODES = 0;
// All production decisions use work counts and input order, never elapsed time.
const GLOBAL_NODES_PER_CUBE = 20000000;
const POOL_QUANTUM = 1048576;
function createSearch(cube, initialLimit = INITIAL_NODE_BUDGET) {
  const initial = solve(cube, { maxLength: 22, nodes: initialLimit, first: true });
  let best = initial.moves && verify(cube, initial.moves) ? initial.moves : null;
  let initialNodes = initial.nodes;
  const shared = { length: best ? best.length : 31, nodes: 0 };
  const views = [];
  let lowerBound = 0;
  for (const orientation of ORIENTATIONS) {
    const base = parseCube(orientFacelets(cube.toFacelets(), orientation));
    for (let inv = 0; inv < 2; inv++) {
      const searchCube = inv ? inverse(base) : base;
      const f = COORD.flip.get(searchCube), t = COORD.twist.get(searchCube), sl = COORD.FRtoBR.get(searchCube) / 24 | 0;
      lowerBound = Math.max(lowerBound, T.sliceFlip[f * N_SLICE1+sl], T.sliceTwist[t * N_SLICE1+sl], T.twistFlip[t * N_FLIP + f]);
      views.push({ iterator: searchView(searchCube, shared), orientation, inv, done: false });
    }
  }
  return { cube, best, shared, views, lowerBound, cursor: 0, initialNodes, lastImprovement: 0, done: false };
}
function advanceSearch(state, allowance) {
  const { cube, shared, views, lowerBound } = state;
  const start = shared.nodes;
  while (shared.nodes - start < allowance && shared.length > lowerBound) {
    let view = null;
    for (let tried = 0; tried < views.length; tried++) {
      const v = views[state.cursor];
      state.cursor = (state.cursor + 1) % views.length;
      if (!v.done) { view = v; break; }
    }
    if (!view) { state.done = true; break; }
    const step = view.iterator.next(); view.done = step.done;
    if (step.value) {
      let candidate = view.inv ? inverseMoves(step.value) : step.value;
      candidate = candidate.map((m) => mapMoveFace(m, view.orientation.faceReverse));
      if (!verify(cube, candidate)) {
        process.stderr.write('Discarded unverified view remapping; retaining verified backup.\n');
      } else if (candidate.length < shared.length) {
        state.best = candidate; shared.length = candidate.length;
        state.lastImprovement = shared.nodes;
      }
    }
  }
  if (shared.length <= lowerBound) state.done = true;
  return shared.nodes - start;
}
function solveOptimized(cube) {
  const state = createSearch(cube);
  advanceSearch(state, NODE_BUDGET);
  if (!state.best) rescueSearch(state, FALLBACK_NODE_BUDGET);
  LAST_SEARCH_NODES = state.initialNodes + state.shared.nodes;
  return state.best;
}
function rescueSearch(state, allowance) {
  if (allowance <= 0) return 0;
  const fallback = solve(state.cube, { maxLength: 30, nodes: allowance, first: true });
  state.initialNodes += fallback.nodes;
  if (fallback.moves && verify(state.cube, fallback.moves)) {
    state.best = fallback.moves; state.shared.length = fallback.moves.length;
    state.lastImprovement = state.shared.nodes;
  }
  return fallback.nodes;
}
function solveBatch(cubes) {
  initTables();
  const totalBudget = GLOBAL_NODES_PER_CUBE * cubes.length;
  let spent = 0;
  const states = [];
  // Keep startup and 6M-view coverage reserved for all other cubes. A
  // fixed slice can cross its allowance by <=4095 nodes; charge that work.
  const floor = NODE_BUDGET;
  const sliceSlack = NODE_SLICE - 1;
  for (let i = 0; i < cubes.length; i++) {
    const pending = states.reduce((sum, state) => sum + Math.max(0, floor - state.shared.nodes) + sliceSlack, 0);
    const reserve = (cubes.length - i - 1) * (INITIAL_NODE_BUDGET + floor + sliceSlack) + pending;
    const initialLimit = Math.min(INITIAL_NODE_BUDGET, Math.max(0, totalBudget - spent - reserve - floor - sliceSlack));
    const state = createSearch(cubes[i], initialLimit);
    spent += state.initialNodes;
    // Preserve the baseline's alternative-view rescue before serial fallback.
    if (!state.best) {
      spent += advanceSearch(state, Math.min(floor, Math.max(0, totalBudget - spent - reserve - sliceSlack)));
      if (!state.best) spent += rescueSearch(state, Math.min(FALLBACK_NODE_BUDGET, Math.max(0, totalBudget - spent - reserve)));
    }
    if (!state.best) throw new Error('no verified backup within deterministic batch budget');
    states.push(state);
  }
  for (const state of states) {
    const allowance = Math.min(Math.max(0, floor - state.shared.nodes), Math.max(0, totalBudget - spent));
    if (allowance > 0) spent += advanceSearch(state, allowance);
  }
  // Favor longer solutions, discounting searches which have stalled. The
  // integer cross-product makes selection reproducible, including exact ties.
  while (spent < totalBudget) {
    let selected = null;
    for (const state of states) {
      if (state.done) continue;
      if (selected === null) { selected = state; continue; }
      const weight = Math.max(1, state.shared.length - 14);
      const selectedWeight = Math.max(1, selected.shared.length - 14);
      const stale = 2097152 + state.shared.nodes - state.lastImprovement;
      const selectedStale = 2097152 + selected.shared.nodes - selected.lastImprovement;
      if (weight * selectedStale > selectedWeight * stale) selected = state;
    }
    if (selected === null) break;
    spent += advanceSearch(selected, Math.min(POOL_QUANTUM, totalBudget - spent));
  }
  return states.map(state => {
    if (!state.best || !verify(state.cube, state.best)) throw new Error('batch result failed verification');
    return { moves: state.best, nodes: state.initialNodes + state.shared.nodes, initialNodes: state.initialNodes,
      optimizationNodes: state.shared.nodes, batchNodes: spent, batchBudget: totalBudget };
  });
}
function benchmarkOptimized() {
  const next = seeded(0x51a7c0de);
  const t0 = process.hrtime.bigint(); initTables();
  const tableSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  orientationChecks();
  let totalLength = 0, maxLength = 0, totalSeconds = 0, totalGap = 0, totalPoints = 0;
  const records = [];
  for (let trial = 0; trial < 200; trial++) {
    const seq = []; let last = -1;
    const scrambleLength = 16 + next() % 3;
    for (let i = 0; i < scrambleLength; i++) {
      let face; do { face = next() % 6; } while (face === last || face === last - 3);
      last = face; seq.push(face * 3 + next() % 3);
    }
    const cube = apply(solvedCube(), seq);
    const start = process.hrtime.bigint();
    const result = solveOptimized(cube);
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    if (!result || !verify(cube, result)) throw new Error('optimized bench solution failed at ' + trial);
    const par = scrambleLength - 2;
    totalLength += result.length; maxLength = Math.max(maxLength, result.length); totalSeconds += seconds;
    totalGap += result.length - par;
    totalPoints += 200 + 800 * Math.min(1, par / result.length) ** 2;
    records.push({trial, facelets: cube.toFacelets(), scramble: seq.map(m => MOVE_TEXT[m]).join(" "), par, length: result.length, seconds, nodes: LAST_SEARCH_NODES});
  }
  writeFileSync("/tmp/rubik-calibration.json", JSON.stringify({seed: "0x51a7c0de", tableSeconds, records}, null, 2) + "\n");
  process.stdout.write(`PASS: optimized 200 verified; avgLength=${(totalLength / 200).toFixed(3)} maxLength=${maxLength} avgGap=${(totalGap / 200).toFixed(3)} avgPoints=${(totalPoints / 200).toFixed(2)} avgSeconds=${(totalSeconds / 200).toFixed(4)} maxSeconds=${Math.max(...records.map(r=>r.seconds)).toFixed(4)} maxNodes=${Math.max(...records.map(r=>r.nodes))} tableBuildSeconds=${tableSeconds.toFixed(4)} NODE_BUDGET=${NODE_BUDGET}; INITIAL_NODE_BUDGET=${INITIAL_NODE_BUDGET}; FALLBACK_NODE_BUDGET=${FALLBACK_NODE_BUDGET}\n`);
}
function benchmarkRobust500() {
  const next = seeded(0x27b35d91);
  const t0 = process.hrtime.bigint(); initTables();
  const tableSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  orientationChecks();
  let totalLength = 0, maxLength = 0, maxSeconds = 0, totalSeconds = 0, maxNodes = 0;
  for (let trial = 0; trial < 500; trial++) {
    const seq = []; let last = -1;
    const length = 16 + next() % 3;
    for (let i = 0; i < length; i++) {
      let face; do { face = next() % 6; } while (face === last || face === last - 3);
      last = face; seq.push(face * 3 + next() % 3);
    }
    const cube = apply(solvedCube(), seq);
    const start = process.hrtime.bigint();
    const result = solveOptimized(cube);
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    if (!result || !verify(cube, result)) throw new Error('robustness solution failed at ' + trial);
    totalLength += result.length; maxLength = Math.max(maxLength, result.length); totalSeconds += seconds; maxSeconds = Math.max(maxSeconds, seconds); maxNodes = Math.max(maxNodes, LAST_SEARCH_NODES);
  }
  process.stdout.write(`PASS: 500 verified random cubes; avgLength=${(totalLength/500).toFixed(3)} maxLength=${maxLength} avgSeconds=${(totalSeconds/500).toFixed(4)} maxSeconds=${maxSeconds.toFixed(4)} maxNodes=${maxNodes} tableBuildSeconds=${tableSeconds.toFixed(4)}\n`);
}
function benchmark200() {
  const next = seeded(0x51a7c0de);
  const t0 = process.hrtime.bigint(); initTables();
  const tableSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  let totalLength = 0, maxLength = 0, totalSeconds = 0, totalGap = 0, totalPoints = 0;
  for (let trial = 0; trial < 200; trial++) {
    const seq = []; let last = -1;
    const length = 16 + next() % 3;
    for (let i = 0; i < length; i++) {
      let face; do { face = next() % 6; } while (face === last || face === last - 3);
      last = face; seq.push(face * 3 + next() % 3);
    }
    const cube = apply(solvedCube(), seq);
    const start = process.hrtime.bigint();
    const result = solve(cube, { maxLength: 22, first: true });
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    if (!result.moves || !verify(cube, result.moves)) throw new Error('bench solution failed at ' + trial);
    totalLength += result.moves.length; maxLength = Math.max(maxLength, result.moves.length); totalSeconds += seconds;
    totalGap += result.moves.length - (length - 2);
    totalPoints += 200 + 800 * Math.min(1, (length - 2) / result.moves.length) ** 2;
  }
  process.stdout.write(`PASS: 200 verified scrambles; avgLength=${(totalLength / 200).toFixed(3)} maxLength=${maxLength} avgGap=${(totalGap/200).toFixed(3)} avgPoints=${(totalPoints/200).toFixed(2)} avgSeconds=${(totalSeconds / 200).toFixed(4)} tableBuildSeconds=${tableSeconds.toFixed(4)}\n`);
}
function selfTest() {
  const next = seeded(0x6d2b79f5);
  for (let trial = 0; trial < 1000; trial++) {
    const seq = []; let last = -1;
    const length = 1 + next() % 25;
    for (let i = 0; i < length; i++) {
      let face; do { face = next() % 6; } while (face === last || face === last - 3);
      last = face; seq.push(face * 3 + next() % 3);
    }
    const c = apply(solvedCube(), seq);
    if (!apply(c, inverseMoves(seq)).isSolved() || !compose(c, inverse(c)).isSolved()) throw new Error('1000-scramble inverse test failed at ' + trial);
    if (parseCube(c.toFacelets()).toFacelets() !== c.toFacelets()) throw new Error('facelet roundtrip failed at ' + trial);
  }
  orientationChecks();
  initTables();
  const ids = readdirSync(process.env.MAKEFUN_INPUT_DIR ?? '/input').sort();
  const dir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  for (const id of ids) {
    const c = parseCube(readFileSync(join(dir, id, 'cube.txt'), 'utf8').trim());
    const result = solve(c, { maxLength: 22, first: true });
    if (!result.moves || !verify(c, result.moves)) throw new Error('practice baseline verification failed: ' + id);
  }
  process.stdout.write('PASS: 1000 seeded scramble/inverse and facelet roundtrip cases; practice solutions verified.\n');
}
if (process.argv.includes('--robust500')) benchmarkRobust500();
else if (process.argv.includes('--benchOpt200')) benchmarkOptimized();
else if (process.argv.includes('--bench200')) benchmark200();
else if (process.argv.includes('--self-test')) selfTest();
else {
  const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  initTables();
  const ids = readdirSync(INPUT_DIR).sort();
  const cubes = ids.map(id => parseCube(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim()));
  const results = solveBatch(cubes);
  for (let i = 0; i < ids.length; i++) {
    const result = results[i].moves;
    if (!result || !verify(cubes[i], result)) throw new Error(`no verified solution for ${ids[i]}`);
    mkdirSync(join(OUTPUT_DIR, ids[i]), { recursive: true });
    writeFileSync(join(OUTPUT_DIR, ids[i], 'solution.txt'), result.map((m) => MOVE_TEXT[m]).join(' ') + '\n');
  }
}
