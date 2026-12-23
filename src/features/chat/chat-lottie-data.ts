const EASE_IN_OUT_1D = {
  i: { x: [0.42], y: [1] },
  o: { x: [0.58], y: [0] },
};

const EASE_IN_OUT_3D = {
  i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
  o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
};

function makeDotLayer(
  ind: number,
  name: string,
  x: number,
  baseY: number,
  peakFrame: number,
) {
  const start = Math.max(0, peakFrame - 18);
  const end = Math.min(120, peakFrame + 18);
  return {
    ddd: 0,
    ind,
    ty: 4,
    nm: name,
    sr: 1,
    ks: {
      o: { a: 0, k: 100 },
      r: { a: 0, k: 0 },
      p: {
        a: 1,
        k: [
          { ...EASE_IN_OUT_3D, t: 0, s: [x, baseY, 0] },
          ...(start > 0 ? [{ ...EASE_IN_OUT_3D, t: start, s: [x, baseY, 0] }] : []),
          { ...EASE_IN_OUT_3D, t: peakFrame, s: [x, baseY - 6, 0] },
          ...(end < 120 ? [{ ...EASE_IN_OUT_3D, t: end, s: [x, baseY, 0] }] : []),
          { t: 120, s: [x, baseY, 0] },
        ],
      },
      a: { a: 0, k: [0, 0, 0] },
      s: { a: 0, k: [100, 100, 100] },
    },
    ao: 0,
    shapes: [
      {
        ty: "gr",
        it: [
          { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [9, 9] }, nm: "Dot" },
          {
            ty: "fl",
            c: { a: 0, k: [1, 1, 1, 1] },
            o: { a: 0, k: 100 },
            r: 1,
            nm: "Fill",
          },
          {
            ty: "tr",
            p: { a: 0, k: [0, 0] },
            a: { a: 0, k: [0, 0] },
            s: { a: 0, k: [100, 100] },
            r: { a: 0, k: 0 },
            o: { a: 0, k: 100 },
          },
        ],
        nm: "DotGroup",
      },
    ],
    ip: 0,
    op: 120,
    st: 0,
    bm: 0,
  };
}

export const CHAT_BUBBLES_LOTTIE: Record<string, unknown> = {
  v: "5.7.4",
  fr: 60,
  ip: 0,
  op: 120,
  w: 160,
  h: 160,
  nm: "ChatBubblesEmpty",
  ddd: 0,
  assets: [],
  layers: [
    makeDotLayer(1, "Dot1", 56, 84, 24),
    makeDotLayer(2, "Dot2", 72, 84, 42),
    makeDotLayer(3, "Dot3", 88, 84, 60),
    {
      ddd: 0,
      ind: 4,
      ty: 4,
      nm: "PrimaryBubble",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: {
          a: 1,
          k: [
            { ...EASE_IN_OUT_3D, t: 0, s: [72, 84, 0] },
            { ...EASE_IN_OUT_3D, t: 60, s: [72, 79, 0] },
            { t: 120, s: [72, 84, 0] },
          ],
        },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            {
              ty: "rc",
              d: 1,
              s: { a: 0, k: [76, 52] },
              p: { a: 0, k: [0, 0] },
              r: { a: 0, k: 18 },
              nm: "Rect",
            },
            {
              ty: "fl",
              c: { a: 0, k: [0.047, 0.4, 0.894, 1] },
              o: { a: 0, k: 100 },
              r: 1,
              nm: "Fill",
            },
            {
              ty: "tr",
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
          nm: "MainRect",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 5,
      ty: 4,
      nm: "SecondaryBubble",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: {
          a: 1,
          k: [
            { ...EASE_IN_OUT_3D, t: 0, s: [112, 52, 0] },
            { ...EASE_IN_OUT_3D, t: 60, s: [112, 58, 0] },
            { t: 120, s: [112, 52, 0] },
          ],
        },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            {
              ty: "rc",
              d: 1,
              s: { a: 0, k: [42, 28] },
              p: { a: 0, k: [0, 0] },
              r: { a: 0, k: 12 },
              nm: "SmallRect",
            },
            {
              ty: "fl",
              c: { a: 0, k: [0.122, 0.518, 0.353, 1] },
              o: { a: 0, k: 100 },
              r: 1,
              nm: "Fill",
            },
            {
              ty: "tr",
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
          nm: "AccentRect",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 6,
      ty: 4,
      nm: "BackdropGlow",
      sr: 1,
      ks: {
        o: { a: 0, k: 50 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [80, 80, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { ...EASE_IN_OUT_3D, t: 0, s: [92, 92, 100] },
            { ...EASE_IN_OUT_3D, t: 60, s: [104, 104, 100] },
            { t: 120, s: [92, 92, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [120, 120] }, nm: "Halo" },
            {
              ty: "fl",
              c: { a: 0, k: [0.341, 0.616, 1, 1] },
              o: { a: 0, k: 24 },
              r: 1,
              nm: "Fill",
            },
            {
              ty: "tr",
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
          nm: "HaloGroup",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0,
    },
  ],
};

export const CHAT_SPARK_LOTTIE: Record<string, unknown> = {
  v: "5.7.4",
  fr: 60,
  ip: 0,
  op: 120,
  w: 64,
  h: 64,
  nm: "ChatPrivacySpark",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "CoreDot",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [32, 32, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { ...EASE_IN_OUT_3D, t: 0, s: [92, 92, 100] },
            { ...EASE_IN_OUT_3D, t: 60, s: [110, 110, 100] },
            { t: 120, s: [92, 92, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [20, 20] }, nm: "Core" },
            {
              ty: "fl",
              c: { a: 0, k: [0.047, 0.4, 0.894, 1] },
              o: { a: 0, k: 100 },
              r: 1,
              nm: "Fill",
            },
            {
              ty: "tr",
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
          nm: "CoreGroup",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "PulseRing",
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { ...EASE_IN_OUT_1D, t: 0, s: [70] },
            { ...EASE_IN_OUT_1D, t: 90, s: [0] },
            { t: 120, s: [0] },
          ],
        },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [32, 32, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { ...EASE_IN_OUT_3D, t: 0, s: [55, 55, 100] },
            { ...EASE_IN_OUT_3D, t: 90, s: [120, 120, 100] },
            { t: 120, s: [120, 120, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [40, 40] }, nm: "Ring" },
            {
              ty: "st",
              c: { a: 0, k: [0.341, 0.616, 1, 1] },
              o: { a: 0, k: 100 },
              w: { a: 0, k: 4 },
              lc: 2,
              lj: 2,
              nm: "Stroke",
            },
            {
              ty: "tr",
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
          nm: "RingGroup",
        },
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0,
    },
  ],
};

function makeSparkleDotLayer(
  ind: number,
  name: string,
  x: number,
  y: number,
  size: number,
  peakFrame: number,
  rgb: [number, number, number],
) {
  const fadeInStart = Math.max(0, peakFrame - 24);
  const fadeOutEnd = Math.min(120, peakFrame + 24);
  return {
    ddd: 0,
    ind,
    ty: 4,
    nm: name,
    sr: 1,
    ks: {
      o: {
        a: 1,
        k: [
          { ...EASE_IN_OUT_1D, t: 0, s: [18] },
          ...(fadeInStart > 0 ? [{ ...EASE_IN_OUT_1D, t: fadeInStart, s: [18] }] : []),
          { ...EASE_IN_OUT_1D, t: peakFrame, s: [92] },
          ...(fadeOutEnd < 120 ? [{ ...EASE_IN_OUT_1D, t: fadeOutEnd, s: [18] }] : []),
          { t: 120, s: [18] },
        ],
      },
      r: {
        a: 1,
        k: [
          { ...EASE_IN_OUT_1D, t: 0, s: [0] },
          { ...EASE_IN_OUT_1D, t: 60, s: [45] },
          { t: 120, s: [90] },
        ],
      },
      p: { a: 0, k: [x, y, 0] },
      a: { a: 0, k: [0, 0, 0] },
      s: {
        a: 1,
        k: [
          { ...EASE_IN_OUT_3D, t: 0, s: [65, 65, 100] },
          ...(fadeInStart > 0 ? [{ ...EASE_IN_OUT_3D, t: fadeInStart, s: [65, 65, 100] }] : []),
          { ...EASE_IN_OUT_3D, t: peakFrame, s: [115, 115, 100] },
          ...(fadeOutEnd < 120 ? [{ ...EASE_IN_OUT_3D, t: fadeOutEnd, s: [65, 65, 100] }] : []),
          { t: 120, s: [65, 65, 100] },
        ],
      },
    },
    ao: 0,
    shapes: [
      {
        ty: "gr",
        it: [
          {
            ty: "sr",
            sy: 1,
            d: 1,
            pt: { a: 0, k: 4 },
            p: { a: 0, k: [0, 0] },
            r: { a: 0, k: 0 },
            ir: { a: 0, k: size * 0.28 },
            is: { a: 0, k: 0 },
            or: { a: 0, k: size },
            os: { a: 0, k: 0 },
            ix: 1,
            nm: "Star",
          },
          {
            ty: "fl",
            c: { a: 0, k: [...rgb, 1] },
            o: { a: 0, k: 100 },
            r: 1,
            nm: "Fill",
          },
          {
            ty: "tr",
            p: { a: 0, k: [0, 0] },
            a: { a: 0, k: [0, 0] },
            s: { a: 0, k: [100, 100] },
            r: { a: 0, k: 0 },
            o: { a: 0, k: 100 },
          },
        ],
        nm: "SparkleGroup",
      },
    ],
    ip: 0,
    op: 120,
    st: 0,
    bm: 0,
  };
}

export const CHAT_TOAST_SPARKLE_LOTTIE: Record<string, unknown> = {
  v: "5.7.4",
  fr: 60,
  ip: 0,
  op: 120,
  w: 64,
  h: 64,
  nm: "ChatToastSparkle",
  ddd: 0,
  assets: [],
  layers: [
    makeSparkleDotLayer(1, "SparkleMain", 24, 24, 12, 34, [0.22, 0.56, 0.98]),
    makeSparkleDotLayer(2, "SparkleTopRight", 46, 16, 7.5, 62, [0.16, 0.72, 0.62]),
    makeSparkleDotLayer(3, "SparkleBottom", 42, 44, 6.5, 88, [0.46, 0.68, 1]),
  ],
};
