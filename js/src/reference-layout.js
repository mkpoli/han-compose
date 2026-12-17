// @ts-check
import { mapped } from './geometry.js'
import { isTrivialOverlayModifier, parseOverlayModifier } from './parameterized.js'

// Brush-face operand bounds, in a 1000-unit em with an 880-unit ascent.
// 亽 has a short, centered dot below its open roof (TW-Kai U+4EBD).
/** @typedef {{char: string, digest: string, indices: number[], box?: number[]}} DonorPiece */
/** @typedef {{char: string, digest: string, indices?: number[], box: number[], variant?: 'jian-birang', dots?: {char: string, digest: string}} | {parts: DonorPiece[], box?: number[]}} DonorCut */
/** @type {Record<string, Record<string, { encoded: string, donors?: Record<string, DonorCut>, cells: [string, number[], [number, number]?, string?][] }>>} */
const layouts = {
  "pen-writing": {
    // ⿻川井 sets two shorter straight 丨 uprights between 川's three strokes, with two bars across all five.
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: '93ad32b37d398abc5e95722b8cba2f3fb1742da05d09c73a734ea60d11eb6884', indices: [0], box: [312, 105, 377, 695] },
            { char: '丨', digest: '93ad32b37d398abc5e95722b8cba2f3fb1742da05d09c73a734ea60d11eb6884', indices: [0], box: [607, 105, 672, 695] },
            { char: '二', digest: '76ac8df5be07cd9c4677d30717c300fccece346e10ed4acb1c4508dbd65f46a3', indices: [1], box: [0, 220, 1000, 315] },
            { char: '一', digest: '0fd45e016920be5c219f74f26c06b8454424d10696cb4ceff64f4438ea1f7c7b', indices: [0], box: [35, 495, 965, 601] },
          ],
          box: [0, 105, 1000, 695],
        },
      },
      cells: [['川', [0, -120, 823, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿳宀𭕄木': {
      encoded: '𫳍',
      donors: {
        宀: { char: '宋', digest: '9a1897f629a742db6e3432cce4149027264efd703e349350a234d597dc961d52', indices: [0], box: [58, 514, 942, 850] },
        𭕄: { char: '脳', digest: 'ad64c2e8932e40ff1931643b618f7509466dfe134879f26f41c628e19d233e73', indices: [0, 1, 3], box: [216, 350, 785, 591] },
        木: { char: '梨', digest: '0cb34038166bceaa6fea149578900f87f39b7ca58ca45839c9d87ea9efde93dc', indices: [3], box: [43, -88, 957, 376] },
      },
      cells: [['宀', [66, 597, 941, 853]], ['𭕄', [206, 418, 798, 581]], ['木', [62, -81, 943, 380]]],
    },
    '⿰设正': { encoded: '', cells: [['设', [72, -7, 556, 751]], ['正', [529, 55, 927, 696], [-0.30, 0]]] },
    '⿸厂九': { encoded: '', cells: [['厂', [10, -100, 955, 830]], ['九', [265, -105, 978, 655], [-0.30, -0.30]]] },
    '⿱大手': { encoded: '', cells: [['大', [0, 365, 1000, 880]], ['手', [75, -112, 925, 505]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [-0.55, 0]], ['情', [336, -110, 664, 870], [-0.50, 0]], ['意', [696, -110, 1000, 870], [-0.55, 0]]] },
    '⿸广K': { encoded: '', cells: [['广', [-36.4, -120.3, 959.5, 905.6]], ['K', [278.3, -86.2, 873.7, 504.1]]] },
    '⿸疒R': { encoded: '', cells: [['疒', [-25, -115, 975, 895]], ['R', [355, -85, 895, 485]]] },
    '⿻弓冫': {
      encoded: '',
      donors: {
        冫: { char: '弱', digest: '1f55417e69b42eee7531a22df4fb0e08bd11f371d138a1ecd18376c4e6be2b76', indices: [2, 4], box: [180, -50, 520, 255] },
      },
      cells: [['弓', [175, -90, 825, 780]], ['冫', [195, -45, 505, 250]]],
    },
    '⿱天𭑈': { encoded: '𡙎', cells: [['天', [67, 419, 926, 833]], ['𭑈', [35, -75, 969, 369]]] },
    '⿱宀西': { encoded: '', cells: [['宀', [45, 465, 955, 845]], ['西', [160, -88, 840, 582]]] },
  },
  regular: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: '290d1237ceed1641e76d268b2529b83b81b672762d85251c81e90bed5ccdd911', indices: [0], box: [272, 115, 414, 685] },
            { char: '丨', digest: '290d1237ceed1641e76d268b2529b83b81b672762d85251c81e90bed5ccdd911', indices: [0], box: [554, 115, 696, 685] },
            { char: '二', digest: 'b7329b8dfe90e2bd2a483ca5d43f1517aa21a521affd745da05766f5f37dea38', indices: [0], box: [0, 195, 1000, 327] },
            { char: '一', digest: '6b5b4d88748d16ec8b0b2dc3000a42bb10b3f5e08ab64d9ef93f4f0ea4b5c5b6', indices: [0], box: [35, 465, 965, 601] },
          ],
          box: [0, 115, 1000, 685],
        },
      },
      cells: [['川', [0, -120, 851, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿳宀𭕄木': {
      encoded: '𫳍',
      donors: {
        宀: { char: '宋', digest: 'd9512883b06171d6b431d7fc2328e9eba2a87836922aa5287fe84cf2e22108c2', indices: [1], box: [58, 546, 942, 850] },
        𭕄: { char: '巣', digest: '854271dc2551b432e1521599551d57882cb69ff5380cfa36582ab2c494cb9770', indices: [5, 6, 7], box: [216, 355, 770, 584] },
        木: { char: '栄', digest: 'b916ad3c1d3c8403666ed291e7a040222282838efae82986d3e6cb7a927dba0d', indices: [0], box: [43, -88, 957, 376] },
      },
      cells: [['宀', [66, 597, 941, 853]], ['𭕄', [206, 418, 798, 581]], ['木', [62, -81, 943, 380]]],
    },
    '⿰设正': { encoded: '', cells: [['设', [90, -7, 574, 751]], ['正', [511, 55, 909, 696], [0.5, 0.14]]] },
    '⿰示示': { encoded: '', cells: [['示', [-0.0, -120.1, 482.3, 879.9]], ['示', [519.0, -120.1, 1000.2, 879.9]]] },
    '⿸厂九': { encoded: '', cells: [['厂', [15, -105, 965, 835]], ['九', [275, -108, 978, 655], [0.32, 0.45]]] },
    '⿱大手': { encoded: '', cells: [['大', [0, 365, 1000, 880]], ['手', [65, -112, 935, 525]]] },
    '⿱犬一': { encoded: '', cells: [['犬', [12, 128, 988, 880]], ['一', [20, -108, 975, 22]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [0.68, 0]], ['情', [336, -110, 664, 870], [0.45, 0]], ['意', [696, -110, 1000, 870], [0.68, 0]]] },
    '⿸广K': { encoded: '', cells: [['广', [-10, -112, 1000, 888]], ['K', [345, -85, 920, 505]]] },
    '⿸疒R': { encoded: '', cells: [['疒', [-15, -115, 1000, 888]], ['R', [395, -85, 935, 475]]] },
    '⿱龸ド': { encoded: '', cells: [['龸', [7, 495, 982, 933]], ['ド', [213, -148, 837, 512]]] },
    '⿱車🚗': { encoded: '', cells: [['車', [61, 448, 934, 921], [0.18, 0.24]], ['🚗', [1, -160, 994, 430]]] },
    '⿱艹么': { encoded: '', cells: [['艹', [-10, 625, 1010, 955]], ['么', [55, -150, 935, 600], [0.24, 0.24]]] },
    '⿻弓冫': {
      encoded: '',
      donors: {
        冫: { char: '弱', digest: '582dff9b5a173707960ce48c51382a9fd2af100408b7bc55015ddd3a2d3f822d', indices: [3, 5], box: [185, -35, 495, 255] },
      },
      cells: [['弓', [195, -80, 795, 785]], ['冫', [195, -30, 485, 250]]],
    },
  },
  serif: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '井', digest: '9f44d26f68cebe22abcdf709783beefd5bade34f6cf9058bea3813332f839835', indices: [1], box: [302, 105, 404, 695] },
            { char: '井', digest: '9f44d26f68cebe22abcdf709783beefd5bade34f6cf9058bea3813332f839835', indices: [1], box: [620, 105, 722, 695] },
            { char: '井', digest: '9f44d26f68cebe22abcdf709783beefd5bade34f6cf9058bea3813332f839835', indices: [2], box: [0, 240, 1000, 340] },
            { char: '井', digest: '9f44d26f68cebe22abcdf709783beefd5bade34f6cf9058bea3813332f839835', indices: [3], box: [35, 520, 965, 618] },
          ],
          box: [0, 105, 1000, 695],
        },
      },
      cells: [['川', [0, -120, 889, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿰设正': { encoded: '', cells: [['设', [5, -102, 523, 868], [0.65, -0.05]], ['正', [553, -72, 989, 831], [0.81, 0]]] },
    '⿱亠公': { encoded: '', cells: [['亠', [46.6, 604.6, 943.3, 884.0]], ['公', [6.9, -125.6, 997.1, 555.0]]] },
    '⿸厂九': { encoded: '', cells: [['厂', [5, -105, 955, 850]], ['九', [265, -105, 978, 660], [0.35, 0.22]]] },
    '⿱大手': { encoded: '', cells: [['大', [0, 365, 1000, 880]], ['手', [80, -112, 920, 494]]] },
    '⿱犬一': { encoded: '', cells: [['犬', [14.5, 111.4, 986.5, 878.6]], ['一', [7.4, -74.4, 1003.0, 45.1]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [0.80, -0.05]], ['情', [336, -110, 664, 870], [0.60, -0.08]], ['意', [696, -110, 1000, 870], [0.80, -0.05]]] },
    '⿸广K': { encoded: '', cells: [['广', [0, -120, 1000, 880]], ['K', [308, -110, 908, 525]]] },
    '⿸疒R': { encoded: '', cells: [['疒', [0, -120, 1000, 880]], ['R', [365, -110, 918, 525]]] },
    '⿱由攵': {
      encoded: '',
      donors: {
        由: { char: '胄', digest: '2b16c69dfbd17cb1bb63dae5b0ec1bf08d79c0798b2dde8e9e7aafe6d17b1306', indices: [0, 1, 2, 3, 4], box: [148, 359, 872, 889] },
        攵: { char: '變', digest: '7d20a87adae2877a9a7a3b5f2c380ca237fde385dcb76ab300e3f0dc022ae456', indices: [0, 1, 2, 26], box: [29, -122, 969, 419] },
      },
      cells: [['由', [148, 375, 872, 889]], ['攵', [65, -122, 945, 425]]],
    },
    '⿻弓冫': {
      encoded: '',
      donors: {
        冫: { char: '弱', digest: 'e5b4dfa574d80fab09e72142e21dd580cfc23679ee526b963b05ec7099444880', indices: [6, 7], box: [155, -65, 535, 280] },
      },
      cells: [['弓', [120, -80, 910, 805]], ['冫', [165, -60, 520, 275]]],
    },
  },
  woodblock: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: '6e5e56e78a1cc5e11f4d582c1c3f56c4c45ef6a3d7667893f5a1d475a7e2246d', indices: [0], box: [325, 105, 414, 695] },
            { char: '丨', digest: '6e5e56e78a1cc5e11f4d582c1c3f56c4c45ef6a3d7667893f5a1d475a7e2246d', indices: [0], box: [615, 105, 704, 695] },
            { char: '二', digest: '373675e2e81a2a29382a58a77ac57dc25801512bb327be1906d7e495a208eb67', indices: [0], box: [0, 240, 1000, 328] },
            { char: '一', digest: '25560cbb469f39d0ec6d0fc9740be7eaba25bfcc70ec22926c958d2744a14c66', indices: [0], box: [35, 520, 965, 607] },
          ],
          box: [0, 105, 1000, 695],
        },
      },
      cells: [['川', [0, -120, 847, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿱由攵': {
      encoded: '',
      donors: {
        由: { char: '胄', digest: 'ab8dde4d70f193ce805b4b5ef36db5ffc9ada1af72975b6cb92397fe0e73ea69', indices: [1, 4, 5, 6, 7], box: [146, 346, 874, 846] },
        攵: { char: '變', digest: 'c8b62ba080c68c9b67c6d74b329e13e47a9b81a73c3ef0eda60a99f936901b14', indices: [0, 2], box: [34, -95, 980, 421] },
      },
      cells: [['由', [146, 365, 874, 846]], ['攵', [110, -95, 895, 430]]],
    },
    '⿱龸ド': {
      encoded: '',
      donors: {
        ド: {
          parts: [
            { char: '卜', digest: 'c504555798f16f622a21a13d58ae06a25351057cc072125b5592db6cc2467d8a', indices: [0, 1], box: [285, -100, 745, 515] },
            { char: '丶', digest: '393749a5583586911ec0bfd1f8ed0a598b16880c655fa329e363ebbd2ce14aa6', indices: [0], box: [545, 300, 675, 430] },
            { char: '丶', digest: '393749a5583586911ec0bfd1f8ed0a598b16880c655fa329e363ebbd2ce14aa6', indices: [0], box: [645, 355, 775, 485] },
          ],
          box: [263, -100, 808, 516],
        },
      },
      cells: [['龸', [23, 471, 980, 861]], ['ド', [240, -95, 795, 495]]],
    },
    '⿻弓冫': {
      encoded: '',
      donors: {
        冫: { char: '习', digest: '9a34bae99bcf77302c1b1bf03d33853cb9ce46766c584512f61abf29bf54d8a5', indices: [0, 1], box: [155, -35, 495, 245] },
      },
      cells: [['弓', [115, -115, 896, 832]], ['冫', [165, -30, 485, 240]]],
    },
  },
  sans: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '井', digest: '8e2efc6ebc587a77fdd063de2dfbecd4e9303912c9e83bbee14a7288a9ea81f0', indices: [1], box: [292, 110, 369, 700] },
            { char: '井', digest: '8e2efc6ebc587a77fdd063de2dfbecd4e9303912c9e83bbee14a7288a9ea81f0', indices: [1], box: [622, 110, 699, 700] },
            { char: '井', digest: '8e2efc6ebc587a77fdd063de2dfbecd4e9303912c9e83bbee14a7288a9ea81f0', indices: [2], box: [0, 230, 1000, 311] },
            { char: '井', digest: '8e2efc6ebc587a77fdd063de2dfbecd4e9303912c9e83bbee14a7288a9ea81f0', indices: [3], box: [35, 515, 965, 596] },
          ],
          box: [0, 110, 1000, 700],
        },
      },
      cells: [['川', [0, -120, 870, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿰设正': { encoded: '', cells: [['设', [9, -87, 518, 856], [0.71, -0.09]], ['正', [551, -68, 984, 816], [0.88, -0.12]]] },
    '⿸厂九': { encoded: '', cells: [['厂', [5, -105, 955, 845]], ['九', [268, -105, 978, 660], [0.30, 0.24]]] },
    '⿱大手': { encoded: '', cells: [['大', [0, 365, 1000, 880]], ['手', [80, -112, 920, 490]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [0.65, -0.18]], ['情', [336, -110, 664, 870], [0.55, -0.18]], ['意', [696, -110, 1000, 870], [0.65, -0.18]]] },
    '⿱宀西': { encoded: '', cells: [['宀', [42, 525, 958, 845]], ['西', [145, -80, 855, 588], [0.10, 0]]] },
    '⿸广K': { encoded: '', cells: [['广', [0, -120, 1000, 880]], ['K', [322, -110, 902, 520]]] },
    '⿸疒R': { encoded: '', cells: [['疒', [0, -120, 1000, 880]], ['R', [378, -110, 912, 515]]] },
    '⿻弓冫': {
      encoded: '',
      donors: {
        冫: { char: '弱', digest: 'b2ea86bc5d2eecbb59715975df589137d8a0fe85606c735202e1e345a3764703', indices: [5, 7], box: [160, -65, 520, 245] },
      },
      cells: [['弓', [115, -80, 890, 785]], ['冫', [170, -60, 510, 240]]],
    },
  },
  fangsong: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: '0d1853ea322fe170b5eb9fc01fdc586dd96da8dbabc9514b337f3b3a87f2aefe', indices: [0], box: [307, 105, 415, 695] },
            { char: '丨', digest: '0d1853ea322fe170b5eb9fc01fdc586dd96da8dbabc9514b337f3b3a87f2aefe', indices: [0], box: [564, 105, 672, 695] },
            { char: '二', digest: '9ccb99a156b916da5035a4ffb01a89c9042ca6782a707fe76bafd56356105b0d', indices: [0], box: [0, 215, 1000, 319] },
            { char: '一', digest: '03678b2a2fc852236ce51bfdbcd82b6f0734ea61b9c992995b02fb96a766a755', indices: [0], box: [35, 495, 965, 609] },
          ],
          box: [0, 105, 1000, 695],
        },
      },
      cells: [['川', [0, -120, 812, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿲水水水': {
      encoded: '㴇',
      donors: {
        '水:L': {
          parts: [
            { char: '水', digest: '9a7b55fcceb40c55b309aeb76aee291f0542a306b4ffaf696987862d27be5e76', indices: [1], box: [70, 20, 456, 515] },
            { char: '氺', digest: '6ffe33f7b35fed95d07a60bb2e1b64b726485eb062207b6de488fd0ef94893fb', indices: [0], box: [313, -109, 559, 812] },
            { char: '氺', digest: '6ffe33f7b35fed95d07a60bb2e1b64b726485eb062207b6de488fd0ef94893fb', indices: [4], box: [492, 355, 760, 625] },
            { char: '氺', digest: '6ffe33f7b35fed95d07a60bb2e1b64b726485eb062207b6de488fd0ef94893fb', indices: [3], box: [498, 125, 775, 365] },
          ],
        },
      },
      cells: [
        ['水', [48, -96, 352, 816], [0.75, 0], '水:L'],
        ['水', [316, -96, 620, 816], [0.75, 0], '水:L'],
        ['水', [584, -104, 948, 822], [0.75, 0]],
      ],
    },
    '⿰入鳥': {
      encoded: '鳰',
      donors: {
        入: { char: '入', digest: 'b97563dd396d96a7c55e1eddd139f0b5c394bdaa64b700a0ac209e1de1946647', indices: [0], box: [-15.0, 110.0, 408.0, 695.0] },
        鳥: { char: '鴿', digest: 'a2f760a57fb5fdd777580804286b950909ce6a3c8aeda68b53b7bd828ffbd751', indices: [0, 3, 5, 6, 7], box: [401.6, -140.4, 991.4, 923.7] },
      },
      cells: [['入', [-15.0, 110.0, 408.0, 695.0], [1.05, 0.50]], ['鳥', [401.6, -140.4, 991.4, 923.7]]],
    },
    '⿰柬鳥': {
      encoded: '鶫',
      donors: {
        柬: {
          char: '鶇',
          digest: '02b8086b2c518a1f332b97397e152820153f0f3488b02d8499b07aadb0e3b338',
          variant: 'jian-birang',
          dots: { char: '柬', digest: '03a731234aac8a71071f9356d55a0b71209ea27258765f82dd2994cc3b65e978' },
          box: [0.0, -97.8, 512.9, 868.4],
        },
        鳥: { char: '鶇', digest: '02b8086b2c518a1f332b97397e152820153f0f3488b02d8499b07aadb0e3b338', indices: [1, 5, 7, 8, 9, 10], box: [453.8, -120.0, 1000.0, 880.0] },
      },
      cells: [['柬', [0.0, -97.8, 455.0, 868.4]], ['鳥', [465.0, -120.0, 1000.0, 880.0]]],
    },
    '⿸厂九': { encoded: '', cells: [['厂', [10, -105, 960, 830]], ['九', [268, -105, 978, 650], [0.35, 0.35]]] },
    '⿼叉丶': { encoded: '㕚', cells: [['叉', [-15.5, -127.5, 1000.0, 887.5]], ['丶', [92, 206, 284, 436], [0.35, 0.35]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [0.55, 0]], ['情', [336, -110, 664, 870], [0.50, 0]], ['意', [696, -110, 1000, 870], [0.55, 0]]] },
    '⿵門水': {
      encoded: '閖',
      donors: {
        門: { char: '閑', digest: '4004ab26f7da28e48311a40d3b6714fc6ebc057f783fbde61a991fce6277367c', indices: [0, 1, 3], box: [74.8, -131.7, 933.8, 854.8] },
        水: { char: '水', digest: '9a7b55fcceb40c55b309aeb76aee291f0542a306b4ffaf696987862d27be5e76', indices: [0, 1], box: [252.0, -15.0, 730.0, 440.0] },
      },
      cells: [['門', [74.8, -131.7, 933.8, 854.8]], ['水', [252.0, -15.0, 730.0, 440.0], [0.92, 0.85]]],
    },
    '⿵門玉': {
      encoded: '閠',
      donors: {
        門: { char: '閑', digest: '4004ab26f7da28e48311a40d3b6714fc6ebc057f783fbde61a991fce6277367c', indices: [0, 1, 3], box: [78.8, -128.5, 935.5, 854.6] },
        玉: { char: '玉', digest: '5f65c177677739373bb34af95f654af20f3a8b3064a29654ebd966efdd3dabba', indices: [0, 1], box: [260.0, 12.0, 722.0, 425.0] },
      },
      cells: [['門', [78.8, -128.5, 935.5, 854.6]], ['玉', [260.0, 12.0, 722.0, 425.0], [0.85, 0.78]]],
    },
    '⿵門山': {
      encoded: '閊',
      donors: {
        門: { char: '閑', digest: '4004ab26f7da28e48311a40d3b6714fc6ebc057f783fbde61a991fce6277367c', indices: [0, 1, 3], box: [73.6, -127.8, 941.9, 853.2] },
        山: { char: '山', digest: 'b812eeb6989532e6d4be729198fb213e30b7f49381a624b8e0be3633172669b6', indices: [0], box: [275.0, 25.0, 710.0, 420.0] },
      },
      cells: [['門', [73.6, -127.8, 941.9, 853.2]], ['山', [275.0, 25.0, 710.0, 420.0], [0.80, 0.95]]],
    },
    '⿰弓哥': {
      encoded: '彁',
      donors: {
        弓: { char: '彊', digest: '5946806cec95b9da527b6c397b4580f8cfaff8bdcafb01828ab1241c96339a24', indices: [0], box: [30.8, -100.5, 374.6, 788.2] },
        哥: { char: '哥', digest: 'e22c3411d97205339c3d2b15069a6e934dba42160f38ff294518e6d804dc34bd', indices: [0, 1, 2, 3, 4], box: [367.9, -120.8, 1008.9, 837.3] },
      },
      cells: [['弓', [30.8, -100.5, 374.6, 788.2]], ['哥', [367.9, -120.8, 1008.9, 837.3]]],
    },
    '⿱海土': {
      encoded: '塰',
      donors: {
        海: { char: '海', digest: '5b958c2a6c73e5b61f527ca3b94994228647485719c6f36ca61e7cc9c4cd070b', indices: [0, 1, 2, 3, 4, 5, 6, 7, 8], box: [13.7, 282.1, 997.8, 893.5] },
        土: { char: '埜', digest: '26436b175da7707fbfd128ca8e29bbc2bfe75a69d2f640dd74d4e92b93cfb238', indices: [0], box: [36.4, -89.4, 988.7, 268.1] },
      },
      cells: [['海', [13.7, 282.1, 997.8, 893.5]], ['土', [36.4, -89.4, 988.7, 268.1]]],
    },
    '⿱沙邑': { encoded: '䣉', cells: [['沙', [155, 400, 855, 834]], ['邑', [251, -56, 902, 368]]] },
    '⿳宀𭕄木': {
      encoded: '𫳍',
      donors: {
        宀: { char: '宋', digest: '693e867b7614c75ae4b9a196dd0a6b954086c7ff051e9afba35dcad6c74b78f7', indices: [0, 1], box: [58, 514, 942, 850] },
        𭕄: { char: '脳', digest: 'f3ecea561b15851e58679c16d71f94d07649200e571b2a9d40768f9bf17eaa26', indices: [3, 4, 5], box: [216, 350, 785, 591] },
        木: { char: '梨', digest: '1414be6596e576a48eb978a72975ef0d888881e39652f72e5a9d4fc067d7a677', indices: [0], box: [43, -88, 957, 376] },
      },
      cells: [['宀', [66, 597, 941, 853]], ['𭕄', [206, 418, 798, 581]], ['木', [62, -81, 943, 380]]],
    },
    '⿰糸ソ': { encoded: '', cells: [['糸', [55, -65, 477, 810]], ['ソ', [517, 98, 947, 635]]] },
    // 此 keeps its size in 柴. 力 is 107% of its size in 勢 on both axes.
    // U+324C2 (UK-20135) places the diagonal of 力 below the gap between 止 and 匕.
    '⿱此力': {
      encoded: '𲓂',
      donors: {
        此: { char: '柴', digest: 'da2e6add454a816d65d1b60018967c626d02b14d6a0db773a505d06200a89ca8', indices: [1, 2], box: [17, 360, 967, 878] },
        力: { char: '勢', digest: 'eaf9a38981492daf27cfb6ef37a625baabd5b65a137b22a9c2fe4e9911530141', indices: [0], box: [86, -39, 923, 425] },
      },
      cells: [['此', [74, 325, 930, 810]], ['力', [94, -64, 880, 338]]],
    },
    '⿰设正': { encoded: '', cells: [['设', [82, -7, 566, 751]], ['正', [519, 55, 917, 696], [0.30, 0.10]]] },
    '⿱𠆢丶': { encoded: '亽', cells: [['人', [62, 265, 964, 793]], ['丶', [397, 135, 551, 298]]] },
    '⿰示示': { encoded: '', cells: [['示', [-21.3, -109.0, 473.9, 851.6]], ['示', [511.6, -109.0, 1005.8, 851.6]]] },
    '⿱大手': { encoded: '', cells: [['大', [0, 365, 1000, 880]], ['手', [75, -112, 925, 505]]] },
    '⿱犬一': { encoded: '', cells: [['犬', [27.2, 106.3, 956.6, 895.3]], ['一', [20.4, -84.8, 972.4, 38.1]]] },
    '⿱宀西': { encoded: '', cells: [['宀', [38, 455, 962, 835]], ['西', [155, -90, 845, 585], [0.15, 0]]] },
    '⿸广K': { encoded: '', cells: [['广', [-41.2, -108.8, 965.3, 890.1]], ['K', [276.8, -75.6, 878.7, 499.2]]] },
    '⿸疒R': { encoded: '', cells: [['疒', [-29.8, -121.6, 986.2, 897.2]], ['R', [425, -88, 938, 535]]] },
    '⿱由攵': {
      encoded: '',
      donors: {
        由: { char: '胄', digest: 'bc3d74e7a0ea0676185b19bfb2911397e5cbdf427b1fe957c9e09f1a517f312c', indices: [0, 2, 3, 4], box: [136, 383, 867, 918] },
        攵: { char: '變', digest: '82fc9eb27241adf7a9d5ad90edb1c578a019856541bd0ac06e45d467551418e3', indices: [0], box: [36, -104, 973, 447] },
      },
      cells: [['由', [136, 400, 867, 918]], ['攵', [65, -104, 945, 455]]],
    },
    '⿻弓冫': {
      encoded: '',
      donors: {
        冫: { char: '弱', digest: 'a78042bc23927b0ec8465b8f9a8746b297e0e415a5b14bbf3dc0f0d2156faaf9', indices: [4, 5], box: [138, -42, 462, 222] },
      },
      cells: [['弓', [140, -95, 840, 780]], ['冫', [150, -38, 455, 218]]],
    },
  },
}

/** @param {any} node @param {string} style */
export function referenceLayout(node, style) {
  if (!layouts[style] || !Array.isArray(node) || !node.every(child => typeof child === 'string')) return null
  // ⿻[:] and ⿻[x] are the plain overlay; any other modifier asks for its own placement.
  const note = 'note' in node ? String(node.note ?? '') : ''
  if (note && !(node[0] === '⿻' && isTrivialOverlayModifier(parseOverlayModifier(note)))) return null
  return layouts[style][node.join('')] ?? null
}

/** @param {[string, number[], [number, number]?, string?][]} cells @param {number[]} region */
export function referenceBoxes(cells, region) {
  return cells.map(([, box]) => mapped(box, [0, -120, 1000, 880], region))
}

/** Layouts of operands that have no single glyph in the font. Each group remains one editor leaf.
 * @type {Record<string, Record<string, [string, number[]][]>>} */
const sourceCells = {
  'pen-writing': {
    '𭑈': [['天', [0, 0, 476, 480]], ['天', [519, 0, 995, 480]]],
  },
}

/** @param {string} char @param {string} style */
export const referenceSources = (char, style) => sourceCells[style]?.[char]
