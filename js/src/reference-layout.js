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
            { char: '丨', digest: 'aabe4c0f157f163a2d1a12310696bebac525fadea126faa8ad176029dc6bfc37', indices: [0], box: [312, 105, 377, 695] },
            { char: '丨', digest: 'aabe4c0f157f163a2d1a12310696bebac525fadea126faa8ad176029dc6bfc37', indices: [0], box: [607, 105, 672, 695] },
            { char: '二', digest: 'fcb16c46552ceac706d73842a2a4ccd5827f9629867c3037f73d94b86e322059', indices: [1], box: [0, 220, 1000, 315] },
            { char: '一', digest: 'e50f46a8e4ae85a8f7214ffe86bb7160ce8d81bd0927d179ffcfa9f5802da639', indices: [0], box: [35, 495, 965, 601] },
          ],
          box: [0, 105, 1000, 695],
        },
      },
      cells: [['川', [0, -120, 823, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿳宀𭕄木': {
      encoded: '𫳍',
      donors: {
        宀: { char: '宋', digest: '0ae592da331afc9c5a74ddff44375b6f43ad4fd7790ecb8d277dc9d8ed98d776', indices: [0], box: [58, 514, 942, 850] },
        𭕄: { char: '脳', digest: 'eac9565a08ff374c79c137a7e9a0dbd2313270a740f8be4a6aa12ff437aeea01', indices: [0, 1, 3], box: [216, 350, 785, 591] },
        木: { char: '梨', digest: '2349401e5f4f37cba9b2d6222a8aca97cbee82747ce50d10eb75788596fe1cb6', indices: [3], box: [43, -88, 957, 376] },
      },
      cells: [['宀', [66, 597, 941, 853]], ['𭕄', [206, 418, 798, 581]], ['木', [62, -81, 943, 380]]],
    },
    '⿰设正': { encoded: '', cells: [['设', [72, -7, 556, 751]], ['正', [529, 55, 927, 696], [-0.30, 0]]] },
    '⿸厂九': { encoded: '', cells: [['厂', [10, -100, 955, 830]], ['九', [265, -105, 978, 655], [-0.30, -0.30]]] },
    '⿱大手': { encoded: '', cells: [['大', [0, 365, 1000, 880]], ['手', [75, -112, 925, 505]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [-0.55, 0]], ['情', [336, -110, 664, 870], [-0.50, 0]], ['意', [696, -110, 1000, 870], [-0.55, 0]]] },
    '⿸广K': { encoded: '', cells: [['广', [-36.4, -120.3, 959.5, 905.6]], ['K', [278.3, -86.2, 873.7, 504.1]]] },
    '⿸疒R': { encoded: '', cells: [['疒', [-25, -115, 975, 895]], ['R', [355, -85, 895, 485]]] },
    '⿱天𭑈': { encoded: '𡙎', cells: [['天', [67, 419, 926, 833]], ['𭑈', [35, -75, 969, 369]]] },
    '⿱宀西': { encoded: '', cells: [['宀', [45, 465, 955, 845]], ['西', [160, -88, 840, 582]]] },
  },
  regular: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: '8754b19618028b58ace33f249f09cebf8bda4fe3539ca2ee51ab00f936bd4632', indices: [0], box: [272, 115, 414, 685] },
            { char: '丨', digest: '8754b19618028b58ace33f249f09cebf8bda4fe3539ca2ee51ab00f936bd4632', indices: [0], box: [554, 115, 696, 685] },
            { char: '二', digest: '45a8920580ecfc9d8c637cb2ec7559779ac7285bed3dcf5d9d2c77982d8930e4', indices: [0], box: [0, 195, 1000, 327] },
            { char: '一', digest: '53b0fde706bdd9f687bcd1cf4947368686f859856b31e2d32d3c3d3c23369ae4', indices: [0], box: [35, 465, 965, 601] },
          ],
          box: [0, 115, 1000, 685],
        },
      },
      cells: [['川', [0, -120, 851, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿳宀𭕄木': {
      encoded: '𫳍',
      donors: {
        宀: { char: '宋', digest: '5176c2a35d5cb743cd4da799c9b5f3240bafb23bddd69936f2e92dfb06757dea', indices: [1], box: [58, 546, 942, 850] },
        𭕄: { char: '巣', digest: '6f947f2ce7bf188981c71dbe42c21792117c0d979527cf84c4af737e36243386', indices: [5, 6, 7], box: [216, 355, 770, 584] },
        木: { char: '栄', digest: 'c2ae746cb375ccb1369717b62b01f8fccc9de2e59e2afe47e7cee14cc68626c7', indices: [0], box: [43, -88, 957, 376] },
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
  },
  serif: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '井', digest: '13325e3867e1cb3a3c6af172fd8af2199242f9a889ce81804d001fc203e722f5', indices: [1], box: [302, 105, 404, 695] },
            { char: '井', digest: '13325e3867e1cb3a3c6af172fd8af2199242f9a889ce81804d001fc203e722f5', indices: [1], box: [620, 105, 722, 695] },
            { char: '井', digest: '13325e3867e1cb3a3c6af172fd8af2199242f9a889ce81804d001fc203e722f5', indices: [2], box: [0, 240, 1000, 340] },
            { char: '井', digest: '13325e3867e1cb3a3c6af172fd8af2199242f9a889ce81804d001fc203e722f5', indices: [3], box: [35, 520, 965, 618] },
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
        由: { char: '胄', digest: '7526b95e4cae1bd5ad763511ce726487296b8034d841aec7aa48c3cddecec81e', indices: [0, 1, 2, 3, 4], box: [148, 359, 872, 889] },
        攵: { char: '變', digest: '138d686be81f1374bb983026b362ae89d24e90d6a47aaa983b7443732b87c8db', indices: [0, 1, 2, 26], box: [29, -122, 969, 419] },
      },
      cells: [['由', [148, 375, 872, 889]], ['攵', [65, -122, 945, 425]]],
    },
  },
  woodblock: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: 'b0905b1fb4a11812e0f2a5f9ad55097b7ce41e3831d01c52ce606893bab3bdd0', indices: [0], box: [325, 105, 414, 695] },
            { char: '丨', digest: 'b0905b1fb4a11812e0f2a5f9ad55097b7ce41e3831d01c52ce606893bab3bdd0', indices: [0], box: [615, 105, 704, 695] },
            { char: '二', digest: 'c75301c0b77c17e2008ea27962f08bef6c0534acf345775a07a9e4c57c35b2ee', indices: [0], box: [0, 240, 1000, 328] },
            { char: '一', digest: '75bc33c64c05afd192f3f09bf07a8c66266fc9d8c0ce64f9eb29c7c00d5d199f', indices: [0], box: [35, 520, 965, 607] },
          ],
          box: [0, 105, 1000, 695],
        },
      },
      cells: [['川', [0, -120, 847, 880]], ['井', [0, -120, 1000, 880]]],
    },
    '⿱由攵': {
      encoded: '',
      donors: {
        由: { char: '胄', digest: '6a07b8468e74faa35c50ab120efe66773a422dd2aa360c7c85f39f772ea19a4a', indices: [1, 4, 5, 6, 7], box: [146, 346, 874, 846] },
        攵: { char: '變', digest: '7c1af0837c947c54b9eddd6ce217084221faa0b69d6eb3cf2eab89ac9e793ede', indices: [0, 2], box: [34, -95, 980, 421] },
      },
      cells: [['由', [146, 365, 874, 846]], ['攵', [110, -95, 895, 430]]],
    },
    '⿱龸ド': {
      encoded: '',
      donors: {
        ド: {
          parts: [
            { char: '卜', digest: '92693a52f8d603469842cf772f8402161a59be8668ed49bf48a72eb64ab2eac4', indices: [0, 1], box: [285, -100, 745, 515] },
            { char: '丶', digest: '1721db8f7217db66adac418a45fa97a7e4d140e51f62b3dedd51e20ab41b962d', indices: [0], box: [545, 300, 675, 430] },
            { char: '丶', digest: '1721db8f7217db66adac418a45fa97a7e4d140e51f62b3dedd51e20ab41b962d', indices: [0], box: [645, 355, 775, 485] },
          ],
          box: [263, -100, 808, 516],
        },
      },
      cells: [['龸', [23, 471, 980, 861]], ['ド', [240, -95, 795, 495]]],
    },
  },
  sans: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '井', digest: 'df88b8cac7c85059ee8a7a81c77e81010a91623b55adca910ab77a6de03088fd', indices: [1], box: [292, 110, 369, 700] },
            { char: '井', digest: 'df88b8cac7c85059ee8a7a81c77e81010a91623b55adca910ab77a6de03088fd', indices: [1], box: [622, 110, 699, 700] },
            { char: '井', digest: 'df88b8cac7c85059ee8a7a81c77e81010a91623b55adca910ab77a6de03088fd', indices: [2], box: [0, 230, 1000, 311] },
            { char: '井', digest: 'df88b8cac7c85059ee8a7a81c77e81010a91623b55adca910ab77a6de03088fd', indices: [3], box: [35, 515, 965, 596] },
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
  },
  fangsong: {
    '⿻川井': {
      encoded: '',
      donors: {
        井: {
          parts: [
            { char: '丨', digest: '5ee12cda66677f02028da080932fc19f68bd23c83e5d30d11cf5509060aca6ae', indices: [0], box: [307, 105, 415, 695] },
            { char: '丨', digest: '5ee12cda66677f02028da080932fc19f68bd23c83e5d30d11cf5509060aca6ae', indices: [0], box: [564, 105, 672, 695] },
            { char: '二', digest: '77fb8d3b62d09a70be7ee57c48e75f430351e2747985c9f9f5475adc11e9d4b3', indices: [0], box: [0, 215, 1000, 319] },
            { char: '一', digest: 'fd758feb7055a5bd8c8ff3a068c16e099fc23012b156b3c6004c45355f387531', indices: [0], box: [35, 495, 965, 609] },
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
            { char: '水', digest: '7e2cec0cc9ccd5a99e9a737ac01dd7d53c0bb4e7bc3f1c788993d9be90a3d123', indices: [1], box: [70, 20, 456, 515] },
            { char: '氺', digest: '379a300f1ea750985f9e1db833bcfb2e5f398a441523dfc6ff84cde3422f2008', indices: [0], box: [313, -109, 559, 812] },
            { char: '氺', digest: '379a300f1ea750985f9e1db833bcfb2e5f398a441523dfc6ff84cde3422f2008', indices: [4], box: [492, 355, 760, 625] },
            { char: '氺', digest: '379a300f1ea750985f9e1db833bcfb2e5f398a441523dfc6ff84cde3422f2008', indices: [3], box: [498, 125, 775, 365] },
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
        入: { char: '入', digest: '3ffad9ebabdc91bdfc8ab954fb7db5970b1c312a876ba8b4ed2c3f1bc3a4dd7c', indices: [0], box: [-15.0, 110.0, 408.0, 695.0] },
        鳥: { char: '鴿', digest: '76b14836e79e268e8943e0abd4a96f80ab83bf0627890fdb5c9a22fa378b85fa', indices: [0, 3, 5, 6, 7], box: [401.6, -140.4, 991.4, 923.7] },
      },
      cells: [['入', [-15.0, 110.0, 408.0, 695.0], [1.05, 0.50]], ['鳥', [401.6, -140.4, 991.4, 923.7]]],
    },
    '⿰柬鳥': {
      encoded: '鶫',
      donors: {
        柬: {
          char: '鶇',
          digest: '843307dd43c824aa21a731ddef6bf2673012d125583e785fd21fdeb40a568a02',
          variant: 'jian-birang',
          dots: { char: '柬', digest: '32b26040644b9f2710fb2ae79f000c3ac591fa29678fe786ee733d1a09c1f6f9' },
          box: [0.0, -97.8, 512.9, 868.4],
        },
        鳥: { char: '鶇', digest: '843307dd43c824aa21a731ddef6bf2673012d125583e785fd21fdeb40a568a02', indices: [1, 5, 7, 8, 9, 10], box: [453.8, -120.0, 1000.0, 880.0] },
      },
      cells: [['柬', [0.0, -97.8, 455.0, 868.4]], ['鳥', [465.0, -120.0, 1000.0, 880.0]]],
    },
    '⿸厂九': { encoded: '', cells: [['厂', [10, -105, 960, 830]], ['九', [268, -105, 978, 650], [0.35, 0.35]]] },
    '⿼叉丶': { encoded: '㕚', cells: [['叉', [-15.5, -127.5, 1000.0, 887.5]], ['丶', [92, 206, 284, 436], [0.35, 0.35]]] },
    '⿲意情意': { encoded: '', cells: [['意', [0, -110, 304, 870], [0.55, 0]], ['情', [336, -110, 664, 870], [0.50, 0]], ['意', [696, -110, 1000, 870], [0.55, 0]]] },
    '⿵門水': {
      encoded: '閖',
      donors: {
        門: { char: '閑', digest: 'c480c2c69be38eae1aa7e369ed6d61bbfa3e7fbdeb5c787cb5aac589562d7be0', indices: [0, 1, 3], box: [74.8, -131.7, 933.8, 854.8] },
        水: { char: '水', digest: '7e2cec0cc9ccd5a99e9a737ac01dd7d53c0bb4e7bc3f1c788993d9be90a3d123', indices: [0, 1], box: [252.0, -15.0, 730.0, 440.0] },
      },
      cells: [['門', [74.8, -131.7, 933.8, 854.8]], ['水', [252.0, -15.0, 730.0, 440.0], [0.92, 0.85]]],
    },
    '⿵門玉': {
      encoded: '閠',
      donors: {
        門: { char: '閑', digest: 'c480c2c69be38eae1aa7e369ed6d61bbfa3e7fbdeb5c787cb5aac589562d7be0', indices: [0, 1, 3], box: [78.8, -128.5, 935.5, 854.6] },
        玉: { char: '玉', digest: '9dcae33543c4eb2e95a8994ebe6c97e1472eb592b5e662f5b1d6bff2e0e0800a', indices: [0, 1], box: [260.0, 12.0, 722.0, 425.0] },
      },
      cells: [['門', [78.8, -128.5, 935.5, 854.6]], ['玉', [260.0, 12.0, 722.0, 425.0], [0.85, 0.78]]],
    },
    '⿵門山': {
      encoded: '閊',
      donors: {
        門: { char: '閑', digest: 'c480c2c69be38eae1aa7e369ed6d61bbfa3e7fbdeb5c787cb5aac589562d7be0', indices: [0, 1, 3], box: [73.6, -127.8, 941.9, 853.2] },
        山: { char: '山', digest: '188470c3286072f1bdf3e44efccfaad19e3387b174aa685ea3deaab19b1efd1a', indices: [0], box: [275.0, 25.0, 710.0, 420.0] },
      },
      cells: [['門', [73.6, -127.8, 941.9, 853.2]], ['山', [275.0, 25.0, 710.0, 420.0], [0.80, 0.95]]],
    },
    '⿰弓哥': {
      encoded: '彁',
      donors: {
        弓: { char: '彊', digest: 'b5f3cd82a959ead7171c84e3f950d396ae75085e9c8d03613218d6de97250519', indices: [0], box: [30.8, -100.5, 374.6, 788.2] },
        哥: { char: '哥', digest: 'ef641e8bd416832fa2ff1fdc650590061f7e4f5a915b99dcb17683215bfbc9bf', indices: [0, 1, 2, 3, 4], box: [367.9, -120.8, 1008.9, 837.3] },
      },
      cells: [['弓', [30.8, -100.5, 374.6, 788.2]], ['哥', [367.9, -120.8, 1008.9, 837.3]]],
    },
    '⿱海土': {
      encoded: '塰',
      donors: {
        海: { char: '海', digest: 'ab39a72c94070597eb376f28dc2174ea7a6f187dce93c0f5265352a2a197f9f8', indices: [0, 1, 2, 3, 4, 5, 6, 7, 8], box: [13.7, 282.1, 997.8, 893.5] },
        土: { char: '埜', digest: '44248dce9316f269e1ad29c558c75a364454e90478eeba55b5ba26ab9baaf91a', indices: [0], box: [36.4, -89.4, 988.7, 268.1] },
      },
      cells: [['海', [13.7, 282.1, 997.8, 893.5]], ['土', [36.4, -89.4, 988.7, 268.1]]],
    },
    '⿱沙邑': { encoded: '䣉', cells: [['沙', [155, 400, 855, 834]], ['邑', [251, -56, 902, 368]]] },
    '⿳宀𭕄木': {
      encoded: '𫳍',
      donors: {
        宀: { char: '宋', digest: '99ff4f5d901c8ebe9aea93e0b8e07d967e9e0121ef8001613c0b455da9f25975', indices: [0, 1], box: [58, 514, 942, 850] },
        𭕄: { char: '脳', digest: 'f937dce6dd7e1605c22ec245ba082ea03c4aa15bf225553056332c8f0fb934e5', indices: [3, 4, 5], box: [216, 350, 785, 591] },
        木: { char: '梨', digest: '1702011746dfe844560081ef603994ecd3d0bf529e07e2188b981d91392e92f1', indices: [0], box: [43, -88, 957, 376] },
      },
      cells: [['宀', [66, 597, 941, 853]], ['𭕄', [206, 418, 798, 581]], ['木', [62, -81, 943, 380]]],
    },
    '⿰糸ソ': { encoded: '', cells: [['糸', [55, -65, 477, 810]], ['ソ', [517, 98, 947, 635]]] },
    // 此 keeps its size in 柴. 力 is 107% of its size in 勢 on both axes.
    // U+324C2 (UK-20135) places the diagonal of 力 below the gap between 止 and 匕.
    '⿱此力': {
      encoded: '𲓂',
      donors: {
        此: { char: '柴', digest: '338eaaa0bc9a24b1107d1944f9cf99c237fde52b3e84d71d1b5a735b89007f18', indices: [1, 2], box: [17, 360, 967, 878] },
        力: { char: '勢', digest: '6808073200375462081b8a846f6e8cfab9858d84d2012b04305a06f503f1998e', indices: [0], box: [86, -39, 923, 425] },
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
        由: { char: '胄', digest: 'a21d1fd2fc87adf60d856e49afdde4020e4196ce549fd90f0d46de02ed673d59', indices: [0, 2, 3, 4], box: [136, 383, 867, 918] },
        攵: { char: '變', digest: 'b28310bfdd8ce9bee324fcc7cd6f506740fb4df143d2b22c852314cfe25f60ed', indices: [0], box: [36, -104, 973, 447] },
      },
      cells: [['由', [136, 400, 867, 918]], ['攵', [65, -104, 945, 455]]],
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
