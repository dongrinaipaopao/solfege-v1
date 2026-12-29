import { loadCustomLevels } from './customLevels'
import type { TheoryLevel } from './types'

/**
 * v1.0 内置知识点：A 记谱 / B 节奏 / C 音程 / D 和弦 / E 调式，每章八个知识点、每关 5 题。
 *
 * 题目以文字为主，需要看谱的配 SVG（public/theory/*.svg，MuseScore 排版后裁切）。
 * 机构自编题走 CSV 导入（import.ts），不进这里。
 */
export const INTERVAL_LEVEL: TheoryLevel = {
  id: 'theory-interval-01',
  chapter: '音程',
  index: 1,
  title: '音程的识别',
  knowledgePoint: 'C-01 度数与音数',
  concept: {
    definition:
      '音程是两个音之间的音高距离，用“度数 + 音数”两个维度描述：度数看字母跨度，音数看包含几个全音。',
    points: [
      '度数：从低音到高音，数五线谱上的字母（含两端）。C–E 经过 C、D、E，是 3 度。',
      '音数：看两音之间包含的全音数量。小二度 0.5，大二度 1，小三度 1.5，大三度 2，纯四度 2.5，纯五度 3.5。',
      '同样的度数，音数不同就分大小；纯音程只有纯、增、减，没有“大纯”“小纯”。',
      '单音程在八度内转位：两音上下互换，转位前后度数相加等于 9；大转小、小转大、增转减、减转增、纯转纯。',
    ],
    example:
      'C–E：字母 C、D、E 是 3 度；半音数是 4，即 2 个全音，所以是“大三度”。',
    image: 'interval-third.svg',
    pitfalls: [
      '只数半音、不看字母：C–E 和 C–F♭ 半音数相同，但前者是三度，后者是减四度。',
      '把“音数 1.5”直接当成小三度：还要确认度数，增二度也有三个半音，例如 C 到 D♯。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '谱例中两个音构成什么音程？',
      options: ['大三度', '小三度', '纯四度', '大二度'],
      answer: 0,
      explanation: 'C、D、E 是 3 度；C–E 含 4 个半音（2 个全音），所以是大三度。',
      image: 'interval-third.svg',
    },
    {
      id: 'q2',
      prompt: '下列哪个音程的音数是 1.5？',
      options: ['大二度', '小三度', '大三度', '纯四度'],
      answer: 1,
      explanation: '小三度含 3 个半音，即 1.5 个全音；大二度是 1，大三度是 2，纯四度是 2.5。',
    },
    {
      id: 'q3',
      prompt: '下列哪个是完全协和音程？',
      options: ['大二度', '小二度', '纯五度', '大七度'],
      answer: 2,
      explanation: '纯五度属于完全协和音程；二度、七度都是不协和音程。',
    },
    {
      id: 'q4',
      prompt: '谱例中两个音构成什么音程？',
      options: ['大六度', '小六度', '纯五度', '增五度'],
      answer: 1,
      explanation: 'E、F、G、A、B、C 是 6 度；含 8 个半音（4 个全音），所以是小六度。',
      image: 'interval-sixth.svg',
    },
    {
      id: 'q5',
      prompt: 'C–F（纯四度）转位后是什么音程？',
      options: ['纯四度', '纯五度', '大二度', '小七度'],
      answer: 1,
      explanation: '纯音程转位后仍是纯音程；4 度转位是 5 度，所以 C–F 转位为纯五度。',
    },
  ],
}

export const CHORD_LEVEL: TheoryLevel = {
  id: 'theory-chord-01',
  chapter: '和弦',
  index: 1,
  title: '三和弦的构成',
  knowledgePoint: 'D-01 三和弦与转位',
  concept: {
    definition:
      '三和弦由三个不同音按三度叠置构成；按原位排列时，从下到上依次为根音、三音、五音，转位不改变它们的身份。',
    points: [
      '大三和弦 = 大三度 + 小三度（根音到三音 4 个半音，三音到五音 3 个半音）。',
      '小三和弦 = 小三度 + 大三度（3 个半音 + 4 个半音）。',
      '增三和弦 = 大三度 + 大三度；减三和弦 = 小三度 + 小三度。',
      '转位：三音在低音是第一转位（标记 6），五音在低音是第二转位（标记 6/4）。',
    ],
    example: 'C–E–G 中，C 到 E 是大三度，E 到 G 是小三度，所以是 C 大三和弦。',
    image: 'chord-major.svg',
    pitfalls: [
      '把“根音”当成“最低音”：转位后最低音是三音或五音，根音不一定在下面。',
      '只看五音判断：增三与大三只差五音，必须逐段算三度。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '谱例中的三和弦是什么？',
      options: ['大三和弦', '小三和弦', '增三和弦', '减三和弦'],
      answer: 0,
      explanation: 'C–E 是大三度，E–G 是小三度，所以是 C 大三和弦。',
      image: 'chord-major.svg',
    },
    {
      id: 'q2',
      prompt: '小三和弦的音程结构是？',
      options: ['大三度 + 小三度', '小三度 + 大三度', '小三度 + 小三度', '大三度 + 大三度'],
      answer: 1,
      explanation: '小三和弦先叠小三度，再叠大三度，例如 A–C–E。',
    },
    {
      id: 'q3',
      prompt: '谱例中的三和弦是什么？',
      options: ['大三和弦', '小三和弦', '增三和弦', '减三和弦'],
      answer: 1,
      explanation: 'A–C 是小三度，C–E 是大三度，所以是 A 小三和弦。',
      image: 'chord-minor.svg',
    },
    {
      id: 'q4',
      prompt: '增三和弦的音程结构是？',
      options: ['大三度 + 小三度', '小三度 + 大三度', '大三度 + 大三度', '小三度 + 小三度'],
      answer: 2,
      explanation: '增三和弦由两个大三度叠成，根音到五音是增五度。',
    },
    {
      id: 'q5',
      prompt: 'C 大三和弦的第一转位，最低音是？',
      options: ['C', 'E', 'G', '降 E'],
      answer: 1,
      explanation: '第一转位把三音 E 放到低音，形成 C/E，标记为 6。',
    },
  ],
}

export const MODE_LEVEL: TheoryLevel = {
  id: 'theory-mode-01',
  chapter: '调式',
  index: 1,
  title: '大小调与调号',
  knowledgePoint: 'E-01 自然大小调',
  concept: {
    definition:
      '调式是一组音围绕主音形成的体系。大调明亮，小调暗淡；调号由主音在五度圈上的位置决定。',
    points: [
      '自然大调音阶结构：全全半全全全半（如 C 大调 C–D–E–F–G–A–B–C）。',
      '自然小调音阶结构：全半全全半全全（如 A 小调 A–B–C–D–E–F–G–A）。',
      '关系大小调共用调号，主音相差小三度：C 大调与 A 小调都是无升降。',
      '调号顺序：升号 F–C–G–D–A–E–B，降号反过来；G 大调一个升号，F 大调一个降号。',
    ],
    example: 'C 大调没有升降号；A 小调与它共用调号，所以也是无升降。',
    image: 'scale-major.svg',
    pitfalls: [
      '把“主音”和“第一个音”混为一谈：音阶可以从任何音开始唱，主音才是调的中心。',
      '关系大小调不是同主音：C 大调的关系小调是 A 小调，不是 C 小调。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '自然大调的音阶结构是？',
      options: ['全全半全全全半', '全半全全半全全', '全全全半全全半', '半全全全半全全'],
      answer: 0,
      explanation: '自然大调：全全半全全全半，第三、四音之间和第七、八音之间是半音。',
      image: 'scale-major.svg',
    },
    {
      id: 'q2',
      prompt: 'A 自然小调的关系大调是？',
      options: ['C 大调', 'G 大调', 'F 大调', 'A 大调'],
      answer: 0,
      explanation: '关系大小调主音相差小三度且共用调号，A 小调与 C 大调都是无升降。',
    },
    {
      id: 'q3',
      prompt: 'G 大调的调号是？',
      options: ['一个升号（F♯）', '一个降号（B♭）', '两个升号（F♯、C♯）', '没有升降号'],
      answer: 0,
      explanation: 'G 大调主音在五度圈上比 C 高纯五度，调号增加一个升号 F♯。',
    },
    {
      id: 'q4',
      prompt: '自然小调的音阶结构是？',
      options: ['全全半全全全半', '全半全全半全全', '全全半全半全半', '半全全半全全全'],
      answer: 1,
      explanation: '自然小调：全半全全半全全，第二、三音之间和第五、六音之间是半音。',
      image: 'scale-minor.svg',
    },
    {
      id: 'q5',
      prompt: '调号为三个降号的大调是？',
      options: ['降 E 大调', '降 B 大调', '降 A 大调', 'c 小调'],
      answer: 0,
      explanation: '三个降号是 B♭、E♭、A♭，对应降 E 大调；c 小调是同调号的小调。',
    },
  ],
}


export const RHYTHM_LEVEL: TheoryLevel = {
  id: 'theory-rhythm-01',
  chapter: '节奏',
  index: 1,
  title: '拍号与音值',
  knowledgePoint: 'B-01 拍号与音值',
  concept: {
    definition:
      '拍号写在谱号后面，上面的数字是每小节几拍，下面的数字表示以几分音符为一拍。',
    points: [
      '4/4：每小节 4 拍，以四分音符为一拍，强弱规律是强、弱、次强、弱。',
      '单拍子：2/4、3/4，每小节只有一个强拍；复拍子：6/8、9/8，由两组或三组三拍组成。',
      '以四分音符为一拍时：全音符 4 拍、二分音符 2 拍、四分音符 1 拍、八分音符半拍。',
      '附点延长原音符时值的一半：附点四分音符 = 1.5 拍。',
    ],
    example: '6/8 每小节有 6 个八分音符，分成两组，每组三拍，强弱规律是强、弱、弱、次强、弱、弱。',
    image: 'meter-groups.svg',
    pitfalls: [
      '把 6/8 当成 6 个独立强拍：它是复拍子，按两组三拍来数。',
      '看分母判断拍数：每小节几拍看分子，不看分母。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '4/4 拍每小节有几拍？',
      options: ['2 拍', '3 拍', '4 拍', '6 拍'],
      answer: 2,
      explanation: '拍号上面的数字表示每小节拍数，4/4 是每小节 4 拍。',
    },
    {
      id: 'q2',
      prompt: '按谱例第一小节的拍号和符杠分组判断，这一小节属于哪种拍子？',
      image: 'meter-groups.svg',
      options: ['单拍子', '复拍子', '混合拍子', '变换拍子'],
      answer: 1,
      explanation: '6/8 由两组三拍组成，是复拍子。',
    },
    {
      id: 'q3',
      prompt: '以四分音符为一拍，八分音符是几拍？',
      options: ['1 拍', '半拍', '四分之一拍', '2 拍'],
      answer: 1,
      explanation: '八分音符是四分音符的一半，所以是半拍。',
    },
    {
      id: 'q4',
      prompt: '附点四分音符的时值是多少（以四分音符为一拍）？',
      options: ['1 拍', '1.5 拍', '2 拍', '0.5 拍'],
      answer: 1,
      explanation: '附点延长原时值的一半：1 + 0.5 = 1.5 拍。',
    },
    {
      id: 'q5',
      prompt: '3/4 拍的强弱规律是？',
      options: ['强、弱、弱', '强、弱、次强、弱', '强、强、弱', '弱、强、弱'],
      answer: 0,
      explanation: '3/4 是单拍子，每小节一个强拍，规律是强、弱、弱。',
    },
  ],
}

export const NOTATION_LEVEL: TheoryLevel = {
  id: 'theory-notation-01',
  chapter: '记谱',
  index: 1,
  title: '谱号与音符',
  knowledgePoint: 'A-01 谱号与记谱基础',
  concept: {
    definition:
      '五线谱用五条线和四个间记录音高；谱号决定这些线和间分别代表哪些音。',
    points: [
      '高音谱号又叫 G 谱号，螺旋中心圈住第二线，表示 G。',
      '高音谱表下加一线是中央 C（C4）；下加一间是 D4。',
      '升号（♯）升高半音，降号（♭）降低半音，还原号（♮）取消升降。',
      '音符时值：全音符、二分、四分、八分、十六分，每往后一级时值减半。',
    ],
    example: '高音谱表第一线是 E4，第一间是 F4，第二线是 G4，依次向上。',
    pitfalls: [
      '把下加一线当成 E：高音谱表下加一线是中央 C。',
      '临时升号和调号里的升号不是一回事。临时升号通常只影响同一谱表、本小节内后续同一音名且同一八度的音。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '高音谱号又叫什么谱号？',
      options: ['F 谱号', 'G 谱号', 'C 谱号', 'D 谱号'],
      answer: 1,
      explanation: '高音谱号的螺旋圈住第二线 G，所以叫 G 谱号。',
    },
    {
      id: 'q2',
      prompt: '高音谱表下加一线是什么音？',
      options: ['中央 C', 'E', 'G', 'A'],
      answer: 0,
      explanation: '高音谱表下加一线是中央 C（C4）。',
    },
    {
      id: 'q3',
      prompt: '升号（♯）的作用是？',
      options: ['升高半音', '降低半音', '升高全音', '取消升降'],
      answer: 0,
      explanation: '升号把音升高半音；降号降低半音，还原号取消升降。',
    },
    {
      id: 'q4',
      prompt: '五线谱的五条线之间有几个间？',
      options: ['3 个', '4 个', '5 个', '6 个'],
      answer: 1,
      explanation: '五条线之间有 4 个间，排列是「线—间—线—间—线—间—线—间—线」。',
    },
    {
      id: 'q5',
      prompt: '一个二分音符等于几个四分音符？',
      options: ['1 个', '2 个', '4 个', '半个'],
      answer: 1,
      explanation: '二分音符的时值是四分音符的两倍，所以等于 2 个四分音符。',
    },
  ],
}

export const VALUE_LEVEL: TheoryLevel = {
  id: 'theory-value-01',
  chapter: '记谱',
  index: 2,
  title: '音符时值与休止符',
  knowledgePoint: 'A-02 音符时值与休止符',
  concept: {
    definition:
      '音符的时值表示这个音要持续多久，用音符轮廓区分长短；休止符表示同样长短的静默。',
    points: [
      '时值按二分法递减：全音符 → 二分音符 → 四分音符 → 八分音符 → 十六分音符，每降一级时值减半。',
      '附点延长原音符时值的一半：附点四分音符 = 1 拍 + 0.5 拍 = 1.5 拍（以四分音符为一拍）。',
      '以四分音符为一拍时，四分休止符休止一拍，八分休止符休止半拍。',
      '三连音把本来分成两等份的时值改成三等份，常用于制造推进感。',
    ],
    example: '以四分音符为一拍，附点二分音符 = 2 拍 + 1 拍 = 3 拍。',
    image: 'dotted-value.svg',
    pitfalls: [
      '附点加的是原时值的一半，不是固定加一拍。以四分音符为一拍时，二分音符的附点加一拍，八分音符的附点加四分之一拍。',
      '不要把三连音固定理解成每个音三分之一拍。三个四分音符组成的普通三连音，总时值等于两个普通四分音符。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '一个全音符等于几个十六分音符？',
      options: ['4 个', '8 个', '16 个', '32 个'],
      answer: 2,
      explanation: '每降一级时值减半：全音符 = 2 个二分 = 4 个四分 = 8 个八分 = 16 个十六分。',
    },
    {
      id: 'q2',
      prompt: '以四分音符为一拍，谱例中的第一个音持续几拍？',
      image: 'dotted-value.svg',
      options: ['2 拍', '2.5 拍', '3 拍', '4 拍'],
      answer: 2,
      explanation: '二分音符 2 拍，附点再加一半即 1 拍，共 3 拍。',
    },
    {
      id: 'q3',
      prompt: '以四分音符为一拍时，四分休止符应休止多久？',
      options: ['一拍', '半拍', '两拍', '四分之一拍'],
      answer: 0,
      explanation: '四分休止符与四分音符等长。题目以四分音符为一拍，所以应休止一拍。',
    },
    {
      id: 'q4',
      prompt: '以四分音符为一拍时，由三个四分音符组成的普通三连音总共占几拍？',
      options: ['一拍', '两拍', '三拍', '半拍'],
      answer: 1,
      explanation: '三连音代替原来的两等份，所以三个四分音符平分两个四分音符的时值，共 2 拍。',
    },
    {
      id: 'q5',
      prompt: '附点八分音符的时值是多少（以四分音符为一拍）？',
      options: ['半拍', '0.75 拍', '1 拍', '1.5 拍'],
      answer: 1,
      explanation: '八分音符是半拍，附点再加一半即 0.25 拍，所以是 0.75 拍。',
    },
  ],
}

export const SYNC_LEVEL: TheoryLevel = {
  id: 'theory-rhythm-02',
  chapter: '节奏',
  index: 2,
  title: '节奏型与切分',
  knowledgePoint: 'B-02 节奏型与切分',
  concept: {
    definition:
      '节奏型是经常重复出现的音长组合；切分则是把重音从强拍移到弱拍或弱位的手法。',
    points: [
      '常见节奏型：平均型（四个十六分音符）、附点型（附点八分 + 十六分）、切分型（八分 + 四分 + 八分）。',
      '切分音：重音落在弱拍或弱位上的音，常由跨拍的连线写成，听起来像把拍子“顶”了一下。',
      '延音线连接两个相同音高的音符，使时值相加、奏唱成一个音；圆滑线则表示连贯奏唱。',
      '弱起：乐曲从不完整的小节开始，从弱拍进入，这一小节叫弱起小节。',
    ],
    example:
      '4/4 拍从第一拍正拍开始写「八分 + 四分 + 八分」，中间的四分音符从第一拍后半延续越过第二拍起点，形成切分。',
    pitfalls: [
      '看到连线就当时值相加：只有相同音高才相加，不同音高是圆滑线，每个音仍要唱出来。',
      '把切分当成“速度变快”：切分改变的是重音位置，速度由 Tempo 决定。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '切分音的主要特点是？',
      options: ['重音移到弱拍或弱位', '速度变快', '音高升高', '时值整体缩短'],
      answer: 0,
      explanation: '切分的本质是重音位置改变：强位让给弱位，形成“顶拍”的感觉。',
    },
    {
      id: 'q2',
      prompt: '4/4 拍从第一拍正拍开始，「八分 + 四分 + 八分」这种组合通常叫什么？',
      options: ['平均型节奏', '附点节奏', '切分节奏', '三连音'],
      answer: 2,
      explanation: '中间的四分音符从第一拍后半开始，持续经过第二拍起点，形成典型切分节奏。',
    },
    {
      id: 'q3',
      prompt: '延音线连接两个相同音高的音符时表示？',
      options: ['两个音分别唱', '时值相加，唱成一个音', '升高半音', '在此换气'],
      answer: 1,
      explanation: '延音线把相同音高的音符时值合并成一个长音；圆滑线表示连贯奏唱。',
    },
    {
      id: 'q4',
      prompt: '乐曲从弱拍开始、第一小节不完整，这种开头叫？',
      options: ['弱起', '强起', '散板', '华彩'],
      answer: 0,
      explanation: '从不完整小节、弱拍进入的叫弱起，也叫 pickup。',
    },
    {
      id: 'q5',
      prompt: '以四分音符为一拍，「前八后十六」在一拍内由哪些音符组成？',
      options: ['一个八分 + 两个十六分', '两个十六分 + 一个八分', '三个八分音符', '一个四分 + 两个十六分'],
      answer: 0,
      explanation: '前八后十六 = 前半拍一个八分音符，后半拍两个十六分音符。',
    },
  ],
}

export const INTERVAL_DEEP_LEVEL: TheoryLevel = {
  id: 'theory-interval-02',
  chapter: '音程',
  index: 2,
  title: '音程转位与协和性',
  knowledgePoint: 'C-02 音程转位与协和性',
  concept: {
    definition:
      '转位是把音程的上下两音互换；协和性描述两个音同时响起时是否融合、是否需要解决。',
    points: [
      '单音程在八度范围内转位：前后度数相加等于 9；大转小、小转大、增转减、减转增、纯转纯。',
      '完全协和音程：纯一度、纯四度、纯五度、纯八度。',
      '不完全协和音程：大、小三度，大、小六度。',
      '不协和音程：大、小二度，大、小七度，以及所有增减音程。',
    ],
    example: 'C–E 是大三度，转位成 E–C 就是小六度：3 + 6 = 9，大转小。',
    image: 'interval-inversion.svg',
    pitfalls: [
      '仅凭半音数判断转位不可靠：增四度与减五度都含 6 个半音；应核对度数及性质。',
      '基础音程分类把纯四度列为完全协和。和声写作中，低音上方的四度还要结合声部进行判断，例如四三挂留需要解决。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '谱例第二小节把第一小节的低音移高八度，得到什么音程？',
      image: 'interval-inversion.svg',
      options: ['小六度', '大六度', '纯四度', '小七度'],
      answer: 0,
      explanation: '3 度转位是 6 度，大转小，所以大三度转位为小六度。',
    },
    {
      id: 'q2',
      prompt: '单音程在一个八度范围内转位，转位前后度数之和是？',
      options: ['7', '8', '9', '10'],
      answer: 2,
      explanation: '在八度范围内，单音程及其转位的度数相加为 9，例如 2 度转 7 度。',
    },
    {
      id: 'q3',
      prompt: '下列哪个是不完全协和音程？',
      options: ['纯一度', '小三度', '大二度', '增四度'],
      answer: 1,
      explanation: '大、小三度和大、小六度属于不完全协和；纯一度是完全协和，大二度和增四度不协和。',
    },
    {
      id: 'q4',
      prompt: '增四度转位后是什么音程？',
      options: ['减五度', '纯五度', '增五度', '减四度'],
      answer: 0,
      explanation: '4 度转 5 度，增转减，所以增四度转位是减五度。',
    },
    {
      id: 'q5',
      prompt: '下列哪个音程是不协和音程？',
      options: ['纯八度', '小六度', '大七度', '纯四度'],
      answer: 2,
      explanation: '大七度不协和；纯八度、纯四度完全协和，小六度不完全协和。',
    },
  ],
}

export const SEVENTH_LEVEL: TheoryLevel = {
  id: 'theory-chord-02',
  chapter: '和弦',
  index: 2,
  title: '七和弦与属七',
  knowledgePoint: 'D-02 七和弦与属七和弦',
  concept: {
    definition:
      '七和弦是四个音按三度叠置成的和弦：在三和弦上再叠一个七音，根音到七音构成七度。',
    points: [
      '大小七和弦 = 大三度 + 小三度 + 小三度，也就是大三和弦加上距根音小七度的七音。',
      '建立在调式第 V 级上的大小七和弦叫属七和弦，记作 V7，倾向性最强。',
      '属七和弦通常解决到主和弦：七音下行级进，导音上行到主音。',
      '转位按最低音命名：三音在低音是五六和弦（6/5），五音在低音是三四和弦（4/3），七音在低音是二和弦（2）。',
    ],
    example: '第一小节是原位 G7，低音为根音 G。第二小节把 G 移高八度，三音 B 在最低声部，成为第一转位。',
    image: 'dominant-seventh.svg',
    pitfalls: [
      '把属七当成“属音上的三和弦”：属七必须是四个音，且带小七度。',
      '用根音判断转位：转位看最低音是哪个音，根音不一定在下面。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '七和弦由几个音组成？',
      options: ['2 个', '3 个', '4 个', '5 个'],
      answer: 2,
      explanation: '七和弦在三和弦（3 个音）上再叠一个七音，共 4 个音。',
    },
    {
      id: 'q2',
      prompt: '大小七和弦（属七和弦）的音程结构是？',
      options: ['大三度 + 小三度 + 小三度', '小三度 + 大三度 + 小三度', '大三度 + 小三度 + 大三度', '小三度 + 小三度 + 小三度'],
      answer: 0,
      explanation: '大小七和弦 = 大三和弦 + 小七度，逐段看就是大三度、小三度、小三度。',
    },
    {
      id: 'q3',
      prompt: '谱例第一小节是 C 大调属七和弦，从低到高分别是哪四个音？',
      image: 'dominant-seventh.svg',
      options: ['G–B–D–F', 'G–B–D–F♯', 'G–B♭–D–F', 'G–A–C–E'],
      answer: 0,
      explanation: 'G7 是 G 上的大小七和弦：根音 G、三音 B、五音 D、七音 F（C 大调没有 F♯）。',
    },
    {
      id: 'q4',
      prompt: '属七和弦通常解决到？',
      options: ['主和弦', '下属和弦', '重属和弦', '导和弦'],
      answer: 0,
      explanation: '属七的导音向上、七音向下，双双解决到主和弦，形成 V7–I。',
    },
    {
      id: 'q5',
      prompt: '七和弦的七音在低音时，转位标记是？',
      options: ['6', '6/5', '4/3', '2'],
      answer: 3,
      explanation: '七音在低音是第三转位，叫二和弦，标记为 2。',
    },
  ],
}

export const KEY_LEVEL: TheoryLevel = {
  id: 'theory-mode-02',
  chapter: '调式',
  index: 2,
  title: '调号与五度圈',
  knowledgePoint: 'E-02 调号与五度圈',
  concept: {
    definition:
      '调号写在谱号后面，规定相应音名默认的升降；五度圈把各调按纯五度排成一圈，调号逐个增加。',
    points: [
      '升号顺序固定：F–C–G–D–A–E–B；降号顺序与之相反：B–E–A–D–G–C–F。',
      '升号调：最后一个升号上方小二度就是大调主音，例如一个升号 F♯ → G 大调。',
      '调号有两个或更多降号时，倒数第二个降号就是大调主音，例如两个降号 B♭、E♭ → 降 B 大调。',
      '五度圈顺时针是升号方向（C → G → D → A → E），逆时针是降号方向（C → F → 降 B）。',
    ],
    example: '三个升号 F♯、C♯、G♯，最后一个升号 G♯ 上方小二度是 A，所以是 A 大调。',
    image: 'key-signatures.svg',
    pitfalls: [
      '把最后一个升号本身当主音：要再往上小二度才是主音。',
      '把调号当临时记号：调号管整段，临时记号只管同一小节内的同音高。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '两个升号的调号对应哪个大调？',
      options: ['D 大调', 'G 大调', 'A 大调', 'E 大调'],
      answer: 0,
      explanation: '两个升号是 F♯、C♯，最后一个 C♯ 上方小二度是 D，所以是 D 大调。',
    },
    {
      id: 'q2',
      prompt: '谱例第二小节换了调号，新调号对应哪个大调？',
      image: 'key-signatures.svg',
      options: ['F 大调', '降 E 大调', '降 B 大调', 'A 大调'],
      answer: 2,
      explanation: '新调号依次为 B♭、E♭。倒数第二个降号 B♭ 是大调主音，因此对应降 B 大调。',
    },
    {
      id: 'q3',
      prompt: '四个升号的大调是？',
      options: ['A 大调', 'E 大调', 'B 大调', 'D 大调'],
      answer: 1,
      explanation: '四个升号 F♯、C♯、G♯、D♯，最后一个 D♯ 上方小二度是 E，所以是 E 大调。',
    },
    {
      id: 'q4',
      prompt: '五度圈上，C 大调顺时针一个调是？',
      options: ['F 大调', 'G 大调', 'D 大调', '降 B 大调'],
      answer: 1,
      explanation: '顺时针每次上行纯五度并加一个升号：C → G → D → A。',
    },
    {
      id: 'q5',
      prompt: '一个降号的大调是？',
      options: ['F 大调', 'G 大调', '降 B 大调', 'C 大调'],
      answer: 0,
      explanation: '一个降号是 B♭，对应 F 大调；降 B 大调要两个降号。',
    },
  ],
}

const EXPRESSION_LEVEL: TheoryLevel = {
  id: 'theory-notation-03',
  chapter: '记谱',
  index: 3,
  title: '读懂演奏记号',
  knowledgePoint: 'A-03 力度、反复与连线',
  concept: {
    definition: '演奏记号告诉演奏者用多大力度、怎样连接声音，以及何处延长或回到前文。',
    points: [
      'p 表示弱，f 表示强。cresc. 表示在标记的范围内逐渐增强。',
      '成对的反复记号划出需要再演奏的乐段。首次遇到右反复记号时，回到配对的左反复记号。',
      '延长记号允许演奏者依乐句延长音或休止的时间。延音线把同音高的两个音连成一次发音，圆滑线指示连贯奏唱。',
    ],
    example: '两个同音高的四分音符用延音线跨小节相连。以四分音符为一拍时，起音一次，持续两拍。',
    pitfalls: ['延长记号没有固定的延长倍数。单附点将原时值延长一半。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: '乐句从 p 开始，中途写 cresc.，力度应怎样变化？',
      options: ['从弱逐渐增强', '从强逐渐减弱', '保持弱奏', '突然加快'],
      answer: 0,
      explanation: 'p 给出起始力度，cresc. 指示在随后一段时间内渐强。',
    },
    {
      id: 'q2',
      prompt: '四小节被一对反复记号括住。第一次奏到右反复记号，应回到哪里？',
      options: ['整首曲子的开头', '左反复记号处', '本小节的末拍', '下一小节'],
      answer: 1,
      explanation: '配对的左右反复记号给出了重复段的起点和终点。',
    },
    {
      id: 'q3',
      prompt: '乐句末的休止符上有延长记号，该怎样处理？',
      options: ['把休止改成音符', '休止固定加半拍', '按乐句需要延长停顿', '略过这个休止'],
      answer: 2,
      explanation: '延长记号也可用于休止符，此处应延长静默。',
    },
    {
      id: 'q4',
      prompt: '两个 G4 用延音线连接。唱到第二个 G4 时应怎样处理？',
      options: ['加重音再唱', '换气再唱', '升高半音', '延续前一个音'],
      answer: 3,
      explanation: '延音线连接同音高，后一个音只延续时值。',
    },
    {
      id: 'q5',
      prompt: 'C4、D4、E4 上方共用一条圆滑线，应怎样奏唱？',
      options: ['把三个音都唱成 C4', '连贯地奏唱三个音高', '每个音之间停顿', '只奏首尾两个音'],
      answer: 1,
      explanation: '圆滑线标出一组需要连贯处理的音，各音仍保留自己的音高。',
    },
  ],
}

const PITCH_NAMES_LEVEL: TheoryLevel = {
  id: 'theory-notation-04',
  chapter: '记谱',
  index: 4,
  title: '找到中央 C 的上下八度',
  knowledgePoint: 'A-04 音名、唱名与音组',
  concept: {
    definition: '音名用 C、D、E、F、G、A、B 等字母表示音，唱名用 do、re、mi 等音节唱旋律。八度编号进一步指明音高。',
    points: [
      '科学音高记法以 C 为新一组的起点。从 B3 再上行半音就到 C4。',
      '中央 C 记作 C4，对应小字一组的 c¹。低一个八度的 C3 对应小字组的 c。',
      '固定唱名法中 C 唱 do。用首调唱名法唱大调时，该调的主音唱 do。',
    ],
    example: '同一个 D4，在固定唱名法中唱 re，在 D 大调首调唱名法中唱 do。',
    pitfalls: ['读八度编号时，字母从 G 走到 A 仍在同一组；编号在 B 到上方 C 时改变。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: '用科学音高记法，中央 C 应写作什么？',
      options: ['C3', 'C4', 'C5', 'C6'],
      answer: 1,
      explanation: '中央 C 是 C4，也是小字一组的 c¹。',
    },
    {
      id: 'q2',
      prompt: '小字组的 c 比小字一组的 c¹ 低多少？',
      options: ['一个半音', '一个全音', '纯五度', '纯八度'],
      answer: 3,
      explanation: '同名的 c 在相邻音组中相距一个八度。',
    },
    {
      id: 'q3',
      prompt: '钢琴上的 B3 向上半音是哪一个音？',
      options: ['C3', 'B4', 'C4', 'C♯4'],
      answer: 2,
      explanation: 'B 到上方 C 相距半音，跨过 C 时八度编号加一。',
    },
    {
      id: 'q4',
      prompt: 'G 大调的主音 G 用大调首调唱名法唱什么？',
      options: ['do', 'mi', 'sol', 'la'],
      answer: 0,
      explanation: '大调首调唱名法把 do 放在该调主音上。',
    },
    {
      id: 'q5',
      prompt: '在固定唱名法中，F3 和 F4 的哪项相同？',
      options: ['实际音高', '八度编号', '钢琴键位', '唱名 fa'],
      answer: 3,
      explanation: '两音同名而相隔八度。固定唱名法把自然音 F 唱作 fa。',
    },
  ],
}

const METER_GROUP_LEVEL: TheoryLevel = {
  id: 'theory-rhythm-03',
  chapter: '节奏',
  index: 3,
  title: '给一小节的拍子分组',
  knowledgePoint: 'B-03 单拍子、复拍子与混合拍子',
  concept: {
    definition: '按国内基本乐理的常用分类，可以根据小节内的重音和分组辨认单拍子、复拍子与混合拍子。',
    points: [
      '常见单拍子有二拍子和三拍子。第一拍强，其余拍弱。',
      '同类单拍子组合成复拍子。例如 6/8 按 3+3 分组，两组的开头分别是强位和次强位。',
      '混合拍子在同一小节组合不同拍数的单拍子。例如 5/4 可按 2+3 或 3+2 分组。',
    ],
    example: '把 7/8 的七个八分音符按 2+2+3 圈起，三组的起点分别是第 1、3、5 个音。',
    pitfalls: ['同样是 5/4，分组的先后会改变次强拍的位置。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: '下面哪个拍号常用来表示每小节强、弱、弱的单拍子？',
      options: ['2/4', '3/4', '6/8', '9/8'],
      answer: 1,
      explanation: '以四分音符计，每小节三拍，重音落在第一拍。',
    },
    {
      id: 'q2',
      prompt: '6/8 按 3+3 排列，次强位在第几个八分音符？',
      options: ['第 2 个', '第 3 个', '第 4 个', '第 6 个'],
      answer: 2,
      explanation: '第一至第三个音构成第一组，第四个音开启第二组。',
    },
    {
      id: 'q3',
      prompt: '5/4 按 2+3 分组，按四分音符数，第二组从哪一拍开始？',
      options: ['第 2 拍', '第 3 拍', '第 4 拍', '第 5 拍'],
      answer: 1,
      explanation: '第一组占第 1、2 拍，余下三拍组成第二组。',
    },
    {
      id: 'q4',
      prompt: '7/8 按 3+2+2 分组，组首分别是第几个八分音符？',
      options: ['1、3、5', '1、3、6', '1、4、7', '1、4、6'],
      answer: 3,
      explanation: '第一组占 1–3，第二组占 4–5，第三组占 6–7。',
    },
    {
      id: 'q5',
      prompt: '每小节都把一个 3/4 单拍子和一个 2/4 单拍子合成 5/4。这属于哪一类？',
      options: ['混合拍子', '单拍子', '变换拍子', '散拍子'],
      answer: 0,
      explanation: '两种不同拍数的单拍子组合在同一小节里，形成混合拍子。',
    },
  ],
}

const DANCE_LEVEL: TheoryLevel = {
  id: 'theory-rhythm-04',
  chapter: '节奏',
  index: 4,
  title: '从伴奏看舞步与步伐',
  knowledgePoint: 'B-04 圆舞曲、波尔卡与进行曲',
  concept: {
    definition: '舞曲和进行曲常用反复的节奏配合身体动作。读谱时，可以把拍号、重音、伴奏型和速度放在一起看。',
    points: [
      '圆舞曲常用三拍子伴奏，第一拍弹低音，第二、三拍接和弦。',
      '波尔卡常用明快的二拍子，音乐的弹跳感与舞步相配。',
      '进行曲常有规整、清晰的步伐重音。2/4 可写进行曲，6/8 也可按每小节两大拍组织步伐。',
    ],
    example: '左手每小节弹「低音、和弦、和弦」，按强、弱、弱循环，这是圆舞曲常见的伴奏。',
    pitfalls: ['波尔卡和进行曲都可能写成 2/4。辨认体裁还要看舞步、步伐和伴奏特征。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: '为三拍子圆舞曲配典型伴奏，哪种安排最合适？',
      options: ['低音、和弦交替两次', '低音、和弦、和弦', '低音、低音、低音、和弦', '低音、和弦各占两拍'],
      answer: 1,
      explanation: '第一拍低音落地，后两拍以较轻的和弦应答，形成三拍循环。',
    },
    {
      id: 'q2',
      prompt: '为波尔卡写一段常见风格的舞步伴奏，优先选哪种？',
      options: ['庄重的慢速四拍', '自由延长的散拍', '轻快有弹性的二拍', '舒展的慢速三拍'],
      answer: 2,
      explanation: '波尔卡的常见特征是轻快的二拍子和带弹性的节奏。',
    },
    {
      id: 'q3',
      prompt: '为齐步行进写伴奏，哪种节奏最便于同步落脚？',
      options: ['随意延长各拍', '不断移动小节重音', '每小节停顿不等时长', '等距而清晰的步伐重音'],
      answer: 3,
      explanation: '稳定的拍点让行进者预期下一步落脚的位置。',
    },
    {
      id: 'q4',
      prompt: '一首 6/8 进行曲每小节走两步，两次落脚相隔几个八分音符？',
      options: ['3 个', '2 个', '4 个', '6 个'],
      answer: 0,
      explanation: '6/8 分作两个附点四分音符的大拍，每个大拍占三个八分音符。',
    },
    {
      id: 'q5',
      prompt: '同样用 2/4 拍，哪个谱面标记最直接地提示乐手奏出进行曲的步伐感？',
      options: ['dolce（柔和地）', 'cantabile（如歌地）', 'alla marcia（进行曲风格）', 'legato（连贯地）'],
      answer: 2,
      explanation: 'alla marcia 指示按进行曲风格演奏，可用匀整的节拍表现行进。',
    },
  ],
}

const BUILD_INTERVAL_LEVEL: TheoryLevel = {
  id: 'theory-interval-03',
  chapter: '音程',
  index: 3,
  title: '从指定音构成音程',
  knowledgePoint: 'C-03 音程构成与等音程',
  concept: {
    definition: '构成指定音程，要同时满足字母跨度和半音距离。十二平均律下，听起来相同的两个音程可以有不同的记谱名称。',
    points: [
      '从给定音出发，先按方向数到目标字母，起点和终点都算在内。',
      '再数半音，用升降号调节目标音。例如大三度要跨三个字母位置、四个半音。',
      '等音程可以有不同度数。例如 C4–F♯4 和 C4–G♭4 同为六个半音，分别记作增四度和减五度。',
    ],
    example: '从 E4 向上构成大三度，目标字母是 G。E4 到 G4 只有三个半音，把 G4 升高半音就得到 G♯4。',
    pitfalls: ['钢琴上同一个黑键可有不同音名。构成音程时，等音拼写会改变度数。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: '从 D4 向上构成小三度，应写哪个音？',
      options: ['E♯4', 'F♯4', 'F4', 'G♭4'],
      answer: 2,
      explanation: 'D、E、F 构成三度，D4 到 F4 正好三个半音。',
    },
    {
      id: 'q2',
      prompt: '从 B3 向上构成纯五度，上方音应写作什么？',
      options: ['F4', 'F♯4', 'G♭4', 'G4'],
      answer: 1,
      explanation: 'B 到 F 是五度。B3 到 F4 为六个半音，将 F 升高半音就得到纯五度。',
    },
    {
      id: 'q3',
      prompt: '从 A4 向下构成大三度，下方音是什么？',
      options: ['F4', 'F♯4', 'E4', 'G4'],
      answer: 0,
      explanation: '向下数 A、G、F，A4 与下方 F4 相距四个半音。',
    },
    {
      id: 'q4',
      prompt: '在十二平均律钢琴上，哪一组与 C4–F♯4 同音响、但记作减五度？',
      options: ['C4–F4', 'C4–G4', 'C4–E♯4', 'C4–G♭4'],
      answer: 3,
      explanation: 'G♭4 与 F♯4 同键，C 到 G 的字母跨度为五度，六个半音构成减五度。',
    },
    {
      id: 'q5',
      prompt: '从 F4 向上写增四度，哪个拼写符合要求？',
      options: ['C♭5', 'B4', 'B♭4', 'C5'],
      answer: 1,
      explanation: 'F、G、A、B 是四度。F 到 B 有六个半音，比纯四度宽一个半音。',
    },
  ],
}

const RESOLUTION_LEVEL: TheoryLevel = {
  id: 'theory-interval-04',
  chapter: '音程',
  index: 4,
  title: '追踪两个声部的解决',
  knowledgePoint: 'C-04 不协和音程的解决',
  concept: {
    definition: '在传统调性和声中，解决是把有紧张感的音或音程引向较稳定的位置。应分别追踪两个声部的走向。',
    points: [
      '在 C 大调属七和弦 G–B–D–F 向主和弦的典型解决中，导音 B 上行到主音 C。',
      '属七和弦的七音 F 通常下行一级到 E。B 和 F 的相对高低决定音程是减五度还是增四度。',
      'B 在下、F 在上时，两音向内收拢。F 在下、B 在上时，两音向外展开。',
    ],
    example: '低声部 B3 上行到 C4，高声部 F4 下行到 E4。原来的减五度收拢到大三度。',
    pitfalls: ['先标记谁在低声部。把两个音上下交换后，音程的度数和解决后的音程都会改变。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: 'C 大调属七和弦向主和弦解决，旋律上的导音 B4 通常去哪里？',
      options: ['G4', 'A4', 'D5', 'C5'],
      answer: 3,
      explanation: 'B4 离上方主音 C5 只有半音，典型解决是上行到 C5。',
    },
    {
      id: 'q2',
      prompt: 'C 大调中，属七和弦的七音 F4 按常规下行解决到哪个音？',
      options: ['E4', 'D4', 'G4', 'F♯4'],
      answer: 0,
      explanation: '从 F4 下行一级到 E4，落在主和弦的三音上。',
    },
    {
      id: 'q3',
      prompt: 'B3–F4 分别解决到 C4–E4，两声部如何运动？',
      options: ['一起上行', '向内靠拢', '向外展开', '一起下行'],
      answer: 1,
      explanation: '低声部上行半音，高声部下行半音，两者距离缩小。',
    },
    {
      id: 'q4',
      prompt: 'F4–B4 按 C 大调属七到主和弦的常规进行，解决后的音程是什么？',
      options: ['大三度', '纯五度', '小六度', '大六度'],
      answer: 2,
      explanation: 'F4 下行到 E4，B4 上行到 C5。E4 到 C5 跨六度，共八个半音。',
    },
    {
      id: 'q5',
      prompt: '低声部保持 C4，高声部的挂留音 F4 下行到 E4。这是几度解决到几度？',
      options: ['二度到三度', '七度到六度', '五度到四度', '四度到三度'],
      answer: 3,
      explanation: '从低音 C 数，F 是四度，E 是三度。高声部级进下行形成四三解决。',
    },
  ],
}

const FUNCTION_LEVEL: TheoryLevel = {
  id: 'theory-chord-03',
  chapter: '和弦',
  index: 3,
  title: '辨认主、下属、属功能',
  knowledgePoint: 'D-03 调内正三和弦与功能',
  concept: {
    definition: '在大调中，以第 I、IV、V 级为根音的三和弦称为正三和弦，分别代表主、下属、属功能。',
    points: [
      'T 表示主功能。C 大调的 I 级和弦 C–E–G 为乐句提供稳定的落点。',
      'S 表示下属功能。C 大调的 IV 级和弦 F–A–C 常用来从主功能走向属功能。',
      'D 表示属功能。C 大调的 V 级和弦 G–B–D 含导音 B，常引向主和弦。',
    ],
    example: '给 C 大调的低音 C–F–G–C 分别配本级原位三和弦，得到 I–IV–V–I，功能顺序是 T–S–D–T。',
    pitfalls: ['功能字母 D 表示属功能；具体哪个音是属音，要由调决定。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: 'C 大调中，哪个和弦代表下属功能 S？',
      options: ['G–B–D', 'F–A–C', 'A–C–E', 'C–E–G'],
      answer: 1,
      explanation: '下属音是第四级 F，在它上面叠置调内三度得到 F–A–C。',
    },
    {
      id: 'q2',
      prompt: 'C 大调的属三和弦中，哪个音最直接地以半音上行到主音？',
      options: ['D', 'G', 'B', 'F'],
      answer: 2,
      explanation: '属三和弦 G–B–D 的三音 B 是 C 大调的导音。',
    },
    {
      id: 'q3',
      prompt: '把 C 大调的 I–IV–V–I 改写成功能标记，应选哪一组？',
      options: ['T–S–D–T', 'T–D–S–T', 'S–T–D–S', 'D–S–T–D'],
      answer: 0,
      explanation: 'I、IV、V 分别代表主、下属、属，最后回到主和弦。',
    },
    {
      id: 'q4',
      prompt: 'C 大调中，从 G–B–D 接到 C–E–G，功能怎样变化？',
      options: ['T 到 S', 'S 到 D', 'T 到 D', 'D 到 T'],
      answer: 3,
      explanation: '前一和弦以属音 G 为根，后一和弦以主音 C 为根。',
    },
    {
      id: 'q5',
      prompt: 'C 大调的三个正三和弦中，哪一个含 A 音？',
      options: ['I 级', 'IV 级', 'V 级', '三个都含 A'],
      answer: 1,
      explanation: '三组和弦分别是 C–E–G、F–A–C、G–B–D，其中 IV 级的三音是 A。',
    },
  ],
}

const CADENCE_LEVEL: TheoryLevel = {
  id: 'theory-chord-04',
  chapter: '和弦',
  index: 4,
  title: '辨认乐句的终止式',
  knowledgePoint: 'D-04 正格、半终止与阻碍终止',
  concept: {
    definition: '终止式是乐句收束处的和声进行。判断时要看和弦功能、低音位置和旋律的落音。',
    points: [
      '完全正格终止（perfect authentic cadence，PAC）由原位 V 或 V7 接原位 I，最高声部落在主音。',
      '不完全正格终止（imperfect authentic cadence，IAC）也有属到主的进行，例如原位 V–I 到达时最高声部落在主和弦三音。',
      '半终止（half cadence，HC）停在属和弦。阻碍终止（deceptive cadence，DC）的典型形式是大调 V 级转向 vi 级。',
    ],
    example: 'C 大调句末，低音 G2–C3，上方 B4–C5，和声为原位 V–I。属到主、低音位置和旋律落点都符合 PAC。',
    pitfalls: ['同样是原位 V–I，最高声部落在第三级或第五级时，按 PAC/IAC 分类应判为 IAC。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: 'C 大调句末是原位 V7–I，最高声部收在 C5。这是什么终止？',
      options: ['半终止（HC）', '阻碍终止（DC）', '完全正格终止（PAC）', '不完全正格终止（IAC）'],
      answer: 2,
      explanation: '两和弦都是原位，属到主且最高声部落在主音，符合 PAC。',
    },
    {
      id: 'q2',
      prompt: 'C 大调乐句以原位 V–I 收束，最高声部最后唱 E4。应归为哪一类？',
      options: ['不完全正格终止（IAC）', '完全正格终止（PAC）', '半终止（HC）', '阻碍终止（DC）'],
      answer: 0,
      explanation: '收束在主和弦，但旋律落在三音 E，符合 IAC。',
    },
    {
      id: 'q3',
      prompt: 'C 大调前句以 ii–V 停在 G 大三和弦上。这是哪种终止？',
      options: ['完全正格终止', '半终止', '阻碍终止', '变格终止'],
      answer: 1,
      explanation: '句末和弦是 V 级，乐句暂时停在属功能上。',
    },
    {
      id: 'q4',
      prompt: 'C 大调句末原本期待 V–I，却从 G–B–D 转入 A–C–E。这是哪种典型进行？',
      options: ['半终止', '完全正格终止', '变格终止', '阻碍终止'],
      answer: 3,
      explanation: 'A–C–E 是 vi 级，大调 V–vi 把预期中的主和弦替换为下中音和弦。',
    },
    {
      id: 'q5',
      prompt: '已知 C 大调乐句以原位 V–I 结束，还缺哪条信息才能区分 PAC 和 IAC？',
      options: ['小节编号', '最高声部的落音', '全曲速度', '调号的位置'],
      answer: 1,
      explanation: '原位条件已经满足，最高声部落主音可构成 PAC，落三音或五音则为 IAC。',
    },
  ],
}

const PENTATONIC_LEVEL: TheoryLevel = {
  id: 'theory-mode-03',
  chapter: '调式',
  index: 3,
  title: '在五声音列中找主音',
  knowledgePoint: 'E-03 宫、商、角、徵、羽',
  concept: {
    definition: '中国五声调式用宫、商、角、徵、羽五个正音构成。五个音都可以作主音，调式名称随主音在宫系统中的身份而定。',
    points: [
      '以 C 为宫音时，五个正音依次是 C 宫、D 商、E 角、G 徵、A 羽。',
      '从宫向上数到高八度的宫，相邻音的音程依次为大二度、大二度、小三度、大二度、小三度。',
      '同一宫系统内，改变主音可以改变调式。例如以 D 为主音构成 D 商调式。',
    ],
    example: '谱例从 C 宫上行，依次经过 D 商、E 角、G 徵和 A 羽，回到高八度的 C 宫。',
    image: 'pentatonic-gong.svg',
    pitfalls: ['宫音标明宫系统，主音决定调式。两者只在宫调式中重合。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: '在 C 宫系统的五个正音中，哪个音是角？',
      options: ['D', 'E', 'G', 'A'],
      answer: 1,
      explanation: '从 C 向上依次为 C 宫、D 商、E 角。',
    },
    {
      id: 'q2',
      prompt: '谱例是上行的 C 宫五声音阶，第三个音到第四个音构成什么音程？',
      image: 'pentatonic-gong.svg',
      options: ['大二度', '大三度', '小二度', '小三度'],
      answer: 3,
      explanation: '角音 E 到徵音 G 跨三个字母位置，相距三个半音。',
    },
    {
      id: 'q3',
      prompt: '旋律只用 C、D、E、G、A，并以 A 为稳定主音。应称为什么调式？',
      options: ['A 羽调式', 'A 宫调式', 'C 宫调式', 'D 商调式'],
      answer: 0,
      explanation: '这组音的宫音是 C，其中 A 为羽；以羽为主音即构成羽调式。',
    },
    {
      id: 'q4',
      prompt: '把 C 宫音列整体上移纯五度，G 宫系统的五个正音是什么？',
      options: ['G、A、B、C、D', 'G、A、C、D、F', 'G、A、B、D、E', 'G、B、C、D、F'],
      answer: 2,
      explanation: '逐一移调，C、D、E、G、A 分别变为 G、A、B、D、E。',
    },
    {
      id: 'q5',
      prompt: '两段旋律都用 C 宫系统五个正音。第一段主音是 C，第二段主音是 D，两段是什么关系？',
      options: ['同为宫调式', '同宫系统的不同调式', '两个不同的宫系统', '同为商调式'],
      answer: 1,
      explanation: '两段的宫音都是 C，主音分别为宫音和商音，对应 C 宫调式与 D 商调式。',
    },
  ],
}

const KEY_RELATION_LEVEL: TheoryLevel = {
  id: 'theory-mode-04',
  chapter: '调式',
  index: 4,
  title: '比较两个调的关系',
  knowledgePoint: 'E-04 关系调、同主音调与转调',
  concept: {
    definition: '关系大小调共用调号；同主音大小调共用主音。音乐从原来的调进入并确立新的调性中心，称为转调。',
    points: [
      '从大调主音向下找小三度，可找到关系小调的主音。反过来，从小调向上找小三度可找到关系大调。',
      '同主音大小调以同一个音为中心。例如 G 大调和 G 小调的主音都是 G，但调号不同。',
      '判断新调是否确立，可观察后续的和声、乐句重心以及新调中的终止。',
    ],
    example: 'C 大调中偶尔出现 F♯。若后续持续围绕 G 并以 D7–G 在 G 大调中收束，就有了支持转入 G 大调的证据。',
    pitfalls: ['临时升降号也可能来自经过音或临时的和声变化，仅凭一个升降号无法确定转调。'],
  },
  questions: [
    {
      id: 'q1',
      prompt: 'D 大调的关系小调是哪一个？',
      options: ['D 小调', 'F♯ 小调', 'B 小调', 'G 小调'],
      answer: 2,
      explanation: '从 D 向下小三度到 B，两调的调号都是 F♯、C♯。',
    },
    {
      id: 'q2',
      prompt: 'F 小调的关系大调是哪一个？',
      options: ['A♭ 大调', 'A 大调', 'F 大调', 'D♭ 大调'],
      answer: 0,
      explanation: '由 F 向上小三度到 A♭，F 小调与 A♭ 大调共用四个降号。',
    },
    {
      id: 'q3',
      prompt: 'E 大调和 E 小调之间有什么关系？',
      options: ['关系大小调', '同主音大小调', '同调号同调式', '主音相距小三度'],
      answer: 1,
      explanation: '两者都以 E 为主音，分别采用大调和小调。',
    },
    {
      id: 'q4',
      prompt: 'C 大调谱中只出现一次 F♯，随后马上回到原调终止。仅凭这一个 F♯ 能判断什么？',
      options: ['已转到 G 大调', '已转到 D 大调', '主音一定变为 F♯', '出现了临时变化音'],
      answer: 3,
      explanation: '一处临时升号可以有多种作用，需要后续乐句和和声来判断调性中心。',
    },
    {
      id: 'q5',
      prompt: '哪条线索最能支持一段音乐已从 C 大调转入 G 大调？',
      options: ['旋律短暂经过 F♯ 后回到 C', '第一拍偶尔使用 G 和弦', '后续乐句围绕 G 展开并以 D7–G 终止', '伴奏用 G7–C 结束全曲'],
      answer: 2,
      explanation: '持续的 G 调中心加上新调的属七到主和弦终止，共同支持新调已经确立。',
    },
  ],
}

/** 按考纲顺序 A 记谱 → B 节奏 → C 音程 → D 和弦 → E 调式排列。 */
export const LEDGER_LEVEL: TheoryLevel = {
  id: 'theory-ledger-01',
  chapter: '记谱',
  index: 5,
  title: '加线与八度标记',
  knowledgePoint: 'A-05 加线与八度标记',
  concept: {
    definition:
      '当音高超出五线谱的五线四间时，用短横线（加线）临时扩展谱表；八度标记则用 8 或 15 表示实际音高整体移动。',
    points: [
      '下加线从上往下数：下加一线、下加二线；上加线从下往上数。',
      '高音谱表下加一线是中央 C；低音谱表上加一线也是中央 C。',
      '高音谱号下方写 8（高音谱号下加小 8）表示实际音高比记谱低八度，常见于男高音声部。',
      '15 表示移动两个八度，8 表示一个八度，写在谱号下方为降低、上方为升高。',
    ],
    example:
      '高音谱表上加一线是 A5；下加一线、二线、三线从近到远依次是 C4、A3、F3。',
    pitfalls: [
      '把「下加一线」和「上加一线」搞反：下加线在谱表下方，音更低。',
      '以为 8 只是装饰：它实际改变音高八度，演奏要按移动后的音高。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '高音谱表下加二线是什么音？',
      options: ['A3', '中央 C', 'E4', 'G4'],
      answer: 0,
      explanation: '下加一线是中央 C，再往下一条线（下加二线）是 A3。',
    },
    {
      id: 'q2',
      prompt: '低音谱表上加一线是什么音？',
      options: ['中央 C', 'E3', 'F3', 'A3'],
      answer: 0,
      explanation: '低音谱表上加一线与高音谱表下加一线是同一个音——中央 C。',
    },
    {
      id: 'q3',
      prompt: '高音谱号下方标注小 8 表示什么？',
      options: [
        '升高八度',
        '实际音高比记谱低八度',
        '只弹八分音符',
        '表示八个声部',
      ],
      answer: 1,
      explanation: '谱号下方的小 8 表示实际音高比记谱低一个八度，常用于男高音声部。',
    },
    {
      id: 'q4',
      prompt: '记谱中 15 这个标记表示移动几个八度？',
      options: ['一个', '两个', '三个', '一个半'],
      answer: 1,
      explanation: '15 表示两个八度（8+7 的组合记法），8 表示一个八度。',
    },
    {
      id: 'q5',
      prompt: '上加线和下加线的数法分别是？',
      options: [
        '上、下加线都从离谱表最远的一条往回数',
        '上加线从下往上、下加线从上往下',
        '都从上往下数',
        '都从下往上数',
      ],
      answer: 1,
      explanation: '上加线由谱表上方向外依次为上加一线、二线；下加线由下方向外依次为下加一线、二线。',
    },
  ],
}

export const ACCIDENTAL_LEVEL: TheoryLevel = {
  id: 'theory-accidental-01',
  chapter: '记谱',
  index: 6,
  title: '变音记号的用法',
  knowledgePoint: 'A-06 变音记号与临时记号',
  concept: {
    definition:
      '变音记号可以用于调号，也可以写在音符前作临时记号。调号给出默认升降，临时记号局部改变这个默认值。',
    points: [
      '五种变音记号：升号♯升高半音、降号♭降低半音、还原号♮取消升降、重升×升高全音、重降♭♭降低全音。',
      '临时记号从标记处起，作用于同一谱表、本小节内同一音名且同一八度的音，直到被另一记号替代。跨小节的延音线续音保持原音高。',
      '调号适用于各八度中相应音名，直到调号改变；与临时记号冲突时，临时记号在其有效范围内优先。',
      '新的临时记号可以改变或还原同一谱表上先前的临时升降。',
    ],
    example:
      '同一谱表内，F4 前的临时升号也作用于本小节稍后未标记的 F4，但不作用于 F5。下一小节新起的 F4 若无临时记号，按调号处理。',
    pitfalls: [
      '以为变音记号影响整个八度：它只作用于同一八度的同一音名。',
      '把延音线接过去的同一个音和下一小节新起的音混为一谈：续音不重新起音，保持原音高。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '不考虑跨小节的延音线，临时变音记号从标记处起对哪些后续音有效？',
      options: ['全曲所有同名音', '本小节所有八度的同名音', '同一谱表、本小节、同名且同一八度的音，直到被新记号替代', '本小节内的所有音'],
      answer: 2,
      explanation: '临时记号不自动传到别的八度；本小节内如果出现新记号，则从新记号起按新规则。',
    },
    {
      id: 'q2',
      prompt: '重升记号表示？',
      options: ['升高半音', '升高全音', '降低半音', '取消升降'],
      answer: 1,
      explanation: '重升（×）把音升高两个半音，即一个全音。',
    },
    {
      id: 'q3',
      prompt: '还原号（♮）的作用是？',
      options: [
        '升高半音',
        '降低半音',
        '取消此前的升降，恢复本位音',
        '延长时值',
      ],
      answer: 2,
      explanation: '还原号取消前面或调号中的升降，把音恢复为本位音。',
    },
    {
      id: 'q4',
      prompt: '调号与临时记号冲突时，哪个优先？',
      options: ['调号优先', '临时记号优先', '两者叠加', '视为错误'],
      answer: 1,
      explanation: '临时记号优先于调号；写了临时记号就以临时记号的音高为准。',
    },
    {
      id: 'q5',
      prompt: '同一谱表、同一小节内，第一次 F4 前写有♯，第二次 F4 前没有记号，中间也没有还原号等新记号。第二次 F4 怎么奏？',
      options: [
        '恢复自然 F',
        '仍是升 F，无需重写记号',
        '必须重写♯',
        '按调号处理',
      ],
      answer: 1,
      explanation: '第二次仍奏 F♯4。同一谱表、小节、音名和八度都没变，也没有新记号替代。',
    },
  ],
}

export const ORNAMENT_LEVEL: TheoryLevel = {
  id: 'theory-ornament-01',
  chapter: '记谱',
  index: 7,
  title: '装饰音记号',
  knowledgePoint: 'A-07 装饰音与常用记号',
  concept: {
    definition:
      '装饰音是用小音符或专用符号标记的旋律装饰，通常不在乐谱上为小节另外增加一拍。具体取时方式随装饰音类型和演奏惯例而异。',
    points: [
      '倚音：写在本音前的小音符，常与本音快速连接，分长倚音与短倚音。',
      '波音（〰）：在主音与其上方或下方邻音之间快速交替一次或多次。',
      '颤音（tr）：主音与上方邻音快速交替，持续到记号结束。',
      '回音（∽）：围绕主音按上—主—下—主或反向进行。',
    ],
    example:
      '在 tr 记号下，演奏者需要以主音与上方二度音快速交替，直到记号覆盖的时值结束。',
    pitfalls: [
      '给装饰音另加固定的一拍：它要演奏，但不因此增加小节的记谱拍数。',
      '只看波音记号写在音符上方还是下方来判断方向：要辨认波音符号本身。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '写在主音前的小音符叫什么？',
      options: ['波音', '倚音', '颤音', '回音'],
      answer: 1,
      explanation: '写成小音符、紧贴主音前面的装饰音是倚音。',
    },
    {
      id: 'q2',
      prompt: 'tr 记号表示？',
      options: ['波音', '颤音', '回音', '延长音'],
      answer: 1,
      explanation: 'tr 是颤音记号，主音与上方邻音快速交替。',
    },
    {
      id: 'q3',
      prompt: '正常记谱中，出现装饰音是否会让小节的记谱拍数额外增加一拍？',
      options: [
        '总是多一拍',
        '不会因此增加一拍',
        '只要在本音之前就多一拍',
        '只要写在拍点上就多一拍',
      ],
      answer: 1,
      explanation: '装饰音需要演奏，但不增加小节的记谱拍数；实际怎样安排时值，要看装饰音类型和演奏惯例。',
    },
    {
      id: 'q4',
      prompt: '回音的进行方式是？',
      options: [
        '只奏主音',
        '围绕主音做上—主—下—主式的进行',
        '主音与下方邻音交替',
        '主音延长',
      ],
      answer: 1,
      explanation: '回音围绕主音，按上邻音—主音—下邻音—主音的顺序进行（或反向）。',
    },
    {
      id: 'q5',
      prompt: '只知道波音记号写在音符上方，能判断该用上邻音还是下邻音吗？',
      options: ['一定用上邻音', '不能，还要辨认波音符号', '一定用下邻音', '不需要奏邻音'],
      answer: 1,
      explanation: '谱面上的摆放位置不等于邻音方向；要看该波音符号指的是上邻音还是下邻音。',
    },
  ],
}

export const NUMBERED_LEVEL: TheoryLevel = {
  id: 'theory-numbered-01',
  chapter: '记谱',
  index: 8,
  title: '简谱与五线谱对照',
  knowledgePoint: 'A-08 简谱记法与对照',
  concept: {
    definition:
      '简谱用数字 1–7 表示唱名 do–si，用上下加点表示八度，用下划线表示时值缩短，是国内声乐与民乐常用的记谱法。',
    points: [
      '数字 1–7 对应 do、re、mi、fa、sol、la、si。',
      '数字上方加点表示高八度，下方加点表示低八度，加两个点表示两个八度。',
      '数字下方一条横线表示八分音符，两条表示十六分音符；数字右侧加点表示附点。',
      '0 表示休止；调号写在曲首，如 1=C 表示 do 音高为 C。',
    ],
    example:
      '简谱「1 2 3 4 5」在 1=C 时对应 C D E F G，即 do re mi fa sol。',
    pitfalls: [
      '把简谱的数字当成绝对音高：数字是唱名，实际音高由调号决定。',
      '忽略上下加点：不加点是中音区，加点才改变八度。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '简谱中的数字 1 对应哪个唱名？',
      options: ['re', 'mi', 'do', 'sol'],
      answer: 2,
      explanation: '简谱 1–7 依次对应 do、re、mi、fa、sol、la、si。',
    },
    {
      id: 'q2',
      prompt: '简谱「1=C」表示什么？',
      options: [
        '只能唱一个八度',
        'do 的实际音高是 C',
        '全曲只有一个音',
        '速度为一拍一分钟',
      ],
      answer: 1,
      explanation: '调号 1=C 表示唱名 do 对应实际音高 C，其余音按音阶关系排列。',
    },
    {
      id: 'q3',
      prompt: '数字下方加一条横线表示？',
      options: ['高八度', '低八度', '八分音符', '附点'],
      answer: 2,
      explanation: '下加一条横线表示时值缩短为八分音符，两条为十六分音符。',
    },
    {
      id: 'q4',
      prompt: '简谱中的 0 表示？',
      options: ['空拍休止', '延长音', '高八度', '重音'],
      answer: 0,
      explanation: '0 表示休止，静默多久取决于它的时值记法；不是看到 0 就一定休止一拍。',
    },
    {
      id: 'q5',
      prompt: '数字下方加一个点表示？',
      options: ['高八度', '低八度', '附点延长', '半拍'],
      answer: 1,
      explanation: '数字下方加点表示低八度；上方加点表示高八度。',
    },
  ],
}

export const DOTTED_LEVEL: TheoryLevel = {
  id: 'theory-dotted-01',
  chapter: '节奏',
  index: 5,
  title: '附点与复附点节奏',
  knowledgePoint: 'B-05 附点与复附点',
  concept: {
    definition:
      '附点是写在音符右侧的小圆点，把该音符的时值延长原来的一半；复附点是两个点，第二个点增加第一个点所增加时值的一半，即原时值的四分之一。',
    points: [
      '一个附点 = 原时值 + 原时值的一半，即原时值的 1.5 倍。',
      '附点四分音符 = 四分音符 + 八分音符，是进行曲与圆舞曲里最常见的节奏。',
      '复附点（两点）= 原时值 + 一半 + 四分之一，即原时值的 1.75 倍。',
      '附点也可加在休止符上，写法与含义相同。',
    ],
    example:
      '以四分音符为一拍，附点四分音符（1.5 拍）常与八分音符（0.5 拍）配对，构成「长—短」的附点节奏。',
    pitfalls: [
      '把附点当成「延长一拍」：它延长的是一半，不是固定时值。',
      '复附点只加一个点：复附点要写两个点，时值是 1.75 倍。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '一个附点表示把原音符时值延长多少？',
      options: ['延长一倍', '延长一半', '延长四分之一', '延长两拍'],
      answer: 1,
      explanation: '附点把原时值延长其一半，所以附点音符等于原时值的 1.5 倍。',
    },
    {
      id: 'q2',
      prompt: '附点四分音符等于几拍（以四分音符为一拍）？',
      options: ['1 拍', '1.5 拍', '2 拍', '0.75 拍'],
      answer: 1,
      explanation: '四分音符 1 拍 + 附点 0.5 拍 = 1.5 拍。',
    },
    {
      id: 'q3',
      prompt: '复附点音符的时值是原时值的几倍？',
      options: ['1.25 倍', '1.5 倍', '1.75 倍', '2 倍'],
      answer: 2,
      explanation: '复附点 = 原值 + 一半 + 四分之一 = 1.75 倍。',
    },
    {
      id: 'q4',
      prompt: '附点能否加在休止符上？',
      options: ['不能', '能，含义相同', '只能加在全休止符上', '只能加在八分休止符上'],
      answer: 1,
      explanation: '附点同样可以加在休止符右侧，表示休止时值延长一半。',
    },
    {
      id: 'q5',
      prompt: '以四分音符为一拍，附点四分音符后接八分音符，这一组共几拍？',
      options: ['1.5 拍', '2 拍', '2.5 拍', '3 拍'],
      answer: 1,
      explanation: '附点四分 1.5 拍 + 八分 0.5 拍 = 2 拍，是典型的「长—短」组合。',
    },
  ],
}

export const TUPLET_LEVEL: TheoryLevel = {
  id: 'theory-tuplet-01',
  chapter: '节奏',
  index: 6,
  title: '三连音与连音',
  knowledgePoint: 'B-06 三连音与其他连音',
  concept: {
    definition:
      '连音（tuplet）是把原本应分成若干份的时值，改分成另一数量的等份；最常见的是三连音，用数字 3 标记。',
    points: [
      '常见三连音：把原本两个同类音符的总时值等分为三份；例如三个八分三连音共占两个普通八分音符的时值。',
      '三连音总时值等于它替代的那组音符的总时值。',
      '五连音、六连音、七连音可用相应数字或比例标示；标记可在音符上方或下方，分组清楚时括号可以省略。',
      '连音数字说明时值的特殊划分，重音仍需依据节拍、乐句及重音记号。',
    ],
    example:
      '以四分音符为一拍，三个八分三连音共占一个四分音符的时值；三个四分三连音则共占两拍。',
    pitfalls: [
      '以为三连音是「三个音符各占一拍」：它们共占原来两个音的时值。',
      '误把连音标记的位置当成重音标记：上下位置与括号有无不决定重音。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '三连音的总时值等于？',
      options: [
        '它替代的那组音符的总时值',
        '三个音符各一拍',
        '固定两拍',
        '固定半拍',
      ],
      answer: 0,
      explanation: '连音只改变内部等分数，不改变总时值，所以总时值等于被替代的那组音符。',
    },
    {
      id: 'q2',
      prompt: '一个四分音符的时值里放三个八分音符，这是什么？',
      options: ['附点节奏', '三连音', '切分音', '复附点'],
      answer: 1,
      explanation: '把一个四分音符等分为三份，就是三连音。',
    },
    {
      id: 'q3',
      prompt: '常见八分音符三连音用哪个数字标示？',
      options: ['2', '3', '5', '6'],
      answer: 1,
      explanation: '八分音符三连音常标数字 3，表示普通两个八分音符的时值被等分成三份。',
    },
    {
      id: 'q4',
      prompt: '五连音表示把时值等分为几份？',
      options: ['三份', '四份', '五份', '六份'],
      answer: 2,
      explanation: '连音数字就是等分数，五连音即把时值等分为五份。',
    },
    {
      id: 'q5',
      prompt: '仅凭三连音标记 3，能否判断必须强调第一个音？',
      options: ['能，最后一个音必须重读', '不能，还需看节拍与重音记号', '能，中间一个音必须重读', '能，三个音必然都无重音'],
      answer: 1,
      explanation: '数字 3 只说明时值分组，不能单独决定演奏重音。',
    },
  ],
}

export const TEMPO_LEVEL: TheoryLevel = {
  id: 'theory-tempo-01',
  chapter: '节奏',
  index: 7,
  title: '速度术语与节拍器',
  knowledgePoint: 'B-07 速度术语与节拍器标记',
  concept: {
    definition:
      '速度术语用意大利语写在谱首或段落上，规定演奏的快慢；节拍器标记用每分钟拍数（BPM）给出精确速度。',
    points: [
      '常见速度术语由慢到快：Largo（广板）、Adagio（柔板）、Andante（行板）、Moderato（中板）、Allegro（快板）、Presto（急板）。',
      '节拍器标记写作 ♩ = 60，表示每分钟 60 个四分音符，即每秒一拍。',
      '速度变化术语：rit.（渐慢）、accel.（渐快）、a tempo（恢复原速）。',
      '同一首曲中速度可以改变，改变处要写新术语或新标记。',
    ],
    example:
      '♩ = 120 表示每分钟 120 拍，每拍 0.5 秒，比 ♩ = 60 快一倍。',
    pitfalls: [
      '把 Andante（行板）当成最快的速度：它属于中慢速。',
      '以为 rit. 是渐快：rit.（ritardando）是渐慢。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '速度术语 Allegro 表示？',
      options: ['广板', '行板', '快板', '急板'],
      answer: 2,
      explanation: 'Allegro 是快板，比 Moderato（中板）快、比 Presto（急板）慢。',
    },
    {
      id: 'q2',
      prompt: '节拍器标记 ♩ = 60 表示什么？',
      options: [
        '每分钟 60 个四分音符',
        '每小节 60 拍',
        '全曲 60 秒',
        '每分钟 60 个八分音符',
      ],
      answer: 0,
      explanation: '♩ = 60 表示每分钟演奏 60 个四分音符，即每秒一拍。',
    },
    {
      id: 'q3',
      prompt: 'rit. 这个记号表示？',
      options: ['渐快', '渐慢', '恢复原速', '加强'],
      answer: 1,
      explanation: 'rit.（ritardando）表示逐渐减慢；渐快是 accel.。',
    },
    {
      id: 'q4',
      prompt: '下列速度术语由慢到快排列正确的是？',
      options: [
        'Allegro → Andante → Adagio',
        'Adagio → Andante → Allegro',
        'Presto → Allegro → Andante',
        'Andante → Adagio → Largo',
      ],
      answer: 1,
      explanation: '由慢到快依次为 Adagio（柔板）、Andante（行板）、Allegro（快板）。',
    },
    {
      id: 'q5',
      prompt: 'a tempo 表示？',
      options: ['加快速度', '恢复原来的速度', '自由速度', '停止演奏'],
      answer: 1,
      explanation: 'a tempo 意为「按原速」，用于渐慢或渐快之后回到原速度。',
    },
  ],
}

export const ANACRUSIS_LEVEL: TheoryLevel = {
  id: 'theory-anacrusis-01',
  chapter: '节奏',
  index: 8,
  title: '弱起与不完全小节',
  knowledgePoint: 'B-08 弱起与不完全小节',
  concept: {
    definition:
      '乐曲从小节的弱拍或弱位开始，叫弱起；这种开头的小节拍数不满，称为不完全小节（弱起小节）。',
    points: [
      '弱起小节不计入小节数，通常与最后一小节合起来构成完整小节。',
      '弱起占多少拍由其中音符和休止符的实际时值合计决定，不能仅数音符个数。',
      '弱起让旋律从弱位推进到强位，产生向前推动的感觉。',
      '演唱或演奏时，弱起部分要按实际拍数起唱，不能补足成完整小节。',
    ],
    example:
      '例如 4/4 拍从第 4 拍起唱两个八分音符，这两个音共占一拍，随后进入下一个完整小节。',
    pitfalls: [
      '把弱起小节当成第一小节来数拍：它是不完全小节。',
      '以为弱起必须补满拍数：实际按音符本身时值起唱即可。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '不完全小节指的是？',
      options: [
        '拍数不满的小节',
        '没有小节线的小节',
        '空拍的小节',
        '速度变慢的小节',
      ],
      answer: 0,
      explanation: '不完全小节即拍数不足一个小节的拍数，通常出现在弱起的开头。',
    },
    {
      id: 'q2',
      prompt: '弱起小节在计数时通常？',
      options: [
        '算作第一小节',
        '不计入小节数',
        '算作最后一小节',
        '每两小节算一次',
      ],
      answer: 1,
      explanation: '弱起小节一般不计入小节序号，与最后一小节合起来构成完整小节。',
    },
    {
      id: 'q3',
      prompt: '弱起的作用主要是？',
      options: [
        '让旋律从弱位推向强位，产生推动感',
        '降低难度',
        '标记速度变化',
        '表示转调',
      ],
      answer: 0,
      explanation: '弱起从弱拍或弱位起步，推向强拍，形成向前的动力。',
    },
    {
      id: 'q4',
      prompt: '遇到弱起小节，起唱时应？',
      options: [
        '先空等补满一小节',
        '找准节拍位置，按实际时值起唱',
        '跳过弱起部分',
        '从第二小节开始',
      ],
      answer: 1,
      explanation: '先找准弱拍或弱位，在应有的节拍位置按实际时值起唱，不把弱起补成完整小节。',
    },
    {
      id: 'q5',
      prompt: '弱起小节与最后一小节的关系通常是？',
      options: [
        '两者无关',
        '合起来构成一个完整小节',
        '最后一小节必须删除',
        '最后一小节加倍',
      ],
      answer: 1,
      explanation: '弱起小节的拍数加上最后一小节的拍数，通常正好等于一个完整小节。',
    },
  ],
}

export const NATURAL_INTERVAL_LEVEL: TheoryLevel = {
  id: 'theory-natural-interval-01',
  chapter: '音程',
  index: 5,
  title: '自然音程与变化音程',
  knowledgePoint: 'C-05 自然音程与变化音程',
  concept: {
    definition:
      '自然音程指可在自然大小调音阶中构成的音程类型；变化音程指不能在自然大小调中构成的类型，不能仅凭有无升降号判断。',
    points: [
      '自然音程包括大、小、纯、增四度、减五度五类，都可在自然大调音阶内找到。',
      '增四度（三全音）与减五度在自然大调内已存在，属自然音程。',
      '变化音程如增二度、减七度、增六度等，其类型不见于自然大小调音阶。',
      '判断方法：先确定度数、音数和性质，再按自然音程类型分类；即使有升降号也可能是自然音程。',
    ],
    example:
      'C 到 F 是纯四度（自然音程）；C 到升 F 是增四度（自然音程）；C 到升 D 是增二度（变化音程）。',
    pitfalls: [
      '以为增四度一定是变化音程：它在自然大调里本就存在。',
      '把「增」当成「大」的同义词：增是在纯或大基础上再扩大半音。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '下列哪个音程属于自然音程？',
      options: ['增二度', '减七度', '纯五度', '增六度'],
      answer: 2,
      explanation: '纯五度在自然大调音阶内即可构成，属自然音程；增二度、减七度、增六度需变化音。',
    },
    {
      id: 'q2',
      prompt: '增四度为什么算自然音程？',
      options: [
        '因为它听上去协和',
        '因为它在自然大调音阶内本来就存在',
        '因为它只用白键',
        '因为它是三全音',
      ],
      answer: 1,
      explanation: '自然大调中 F 到 B 就是增四度，因此它属于自然音程。',
    },
    {
      id: 'q3',
      prompt: '下列哪一组都属于变化音程？',
      options: [
        '增二度、减七度',
        '增四度、减五度',
        '大二度、纯四度',
        '小三度、大六度',
      ],
      answer: 0,
      explanation: '增二度和减七度都不能由自然大小调音阶中的两个音构成；增四度、减五度仍是自然音程。',
    },
    {
      id: 'q4',
      prompt: 'C 到升 D 是什么音程？',
      options: ['大二度', '增二度', '小三度', '减三度'],
      answer: 1,
      explanation: 'C 到 D 是大二度，升高 D 后扩大半音，成为增二度（变化音程）。',
    },
    {
      id: 'q5',
      prompt: '纯四度保持度数不变，扩大半音得到什么音程？',
      options: ['增四度', '减五度', '纯五度', '减四度'],
      answer: 0,
      explanation: '纯四度含 5 个半音，扩大半音后为 6 个半音；字母跨度仍是四度，所以为增四度，而非等音的减五度。',
    },
  ],
}

export const COMPOUND_INTERVAL_LEVEL: TheoryLevel = {
  id: 'theory-compound-interval-01',
  chapter: '音程',
  index: 6,
  title: '单音程与复音程',
  knowledgePoint: 'C-06 单音程与复音程',
  concept: {
    definition:
      '八度以内的音程叫单音程；超过八度的音程叫复音程，可看作单音程加一个或几个八度。',
    points: [
      '单音程：度数在 1–8 度之间。',
      '复音程：度数大于 8 度，如九度、十度、十一度。',
      '换算：复音程度数 = 单音程度数 + 7（加一个八度）。',
      '复音程的性质（大、小、纯、增、减）与其对应的单音程相同。',
    ],
    example:
      'C 到高八度的 D 是九度，等于大二度加一个八度；C 到高八度的 E 是十度，等于大三度加八度。',
    pitfalls: [
      '把九度当成「八度加一度」：实际是二度加八度。',
      '以为复音程性质会变：性质与对应单音程一致。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '超过八度的音程称为什么？',
      options: ['单音程', '复音程', '变化音程', '等音程'],
      answer: 1,
      explanation: '八度以内是单音程，超过八度是复音程。',
    },
    {
      id: 'q2',
      prompt: '将单音程向外扩大一个八度，度数如何换算？',
      options: ['度数加 7', '度数加 8', '度数乘 2', '度数减 7'],
      answer: 0,
      explanation: '加一个八度相当于度数加 7，例如二度加八度成为九度。',
    },
    {
      id: 'q3',
      prompt: 'C 到高八度的 E 是什么音程？',
      options: ['六度', '七度', '十度', '十一度'],
      answer: 2,
      explanation: 'C 到 E 是三度，加一个八度后成为十度。',
    },
    {
      id: 'q4',
      prompt: '复音程的性质与其对应单音程相比？',
      options: ['完全相同', '总是增大', '总是减小', '无法判断'],
      answer: 0,
      explanation: '复音程的大小纯增减与其对应的单音程一致。',
    },
    {
      id: 'q5',
      prompt: '下列哪个是单音程？',
      options: ['九度', '十度', '小六度', '十一度'],
      answer: 2,
      explanation: '小六度在八度以内，属单音程；九、十、十一度都超过八度。',
    },
  ],
}

export const CONSONANCE_LEVEL: TheoryLevel = {
  id: 'theory-consonance-01',
  chapter: '音程',
  index: 7,
  title: '协和与不协和音程',
  knowledgePoint: 'C-07 协和性分类',
  concept: {
    definition:
      '音程按听起来是否融合分为协和与不协和；协和又分完全协和与不完全协和，不协和又分柔和与尖锐。',
    points: [
      '完全协和：纯一度、纯八度、纯五度、纯四度。',
      '不完全协和：大三度、小三度、大六度、小六度。',
      '不协和：大二度、小二度、大七度、小七度，以及一切增减音程。',
      '协和性是相对的听觉感受，和声进行中不协和音程需要解决到协和音程。',
    ],
    example:
      '纯五度听起来空旷稳定，属完全协和；小二度非常刺耳，属不协和。',
    pitfalls: [
      '基础音程分类中纯四度属于完全协和；和声写作中低音上方的四度须结合声部语境判断。',
      '以为三六度不协和：大小三度、六度都是不完全协和。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '下列哪个属于完全协和音程？',
      options: ['大三度', '纯五度', '大二度', '小七度'],
      answer: 1,
      explanation: '完全协和包括纯一度、纯八度、纯五度、纯四度。',
    },
    {
      id: 'q2',
      prompt: '大三度属于哪一类？',
      options: ['完全协和', '不完全协和', '不协和', '无法分类'],
      answer: 1,
      explanation: '大小三度与大小六度都属于不完全协和音程。',
    },
    {
      id: 'q3',
      prompt: '下列哪一组都是不协和音程？',
      options: [
        '纯五度、大三度',
        '大二度、小七度',
        '纯四度、小六度',
        '纯八度、小三度',
      ],
      answer: 1,
      explanation: '大二度、小七度以及一切增减音程都属于不协和音程。',
    },
    {
      id: 'q4',
      prompt: '和声进行中，不协和音程通常需要？',
      options: ['延长', '解决到协和音程', '重复', '转调'],
      answer: 1,
      explanation: '不协和音程带来紧张感，需要解决到协和音程以获得稳定。',
    },
    {
      id: 'q5',
      prompt: '按本课基础音程分类，纯四度属于哪一类音程？',
      options: ['完全协和', '不完全协和', '不协和', '变化音程'],
      answer: 0,
      explanation: '纯四度与纯一度、纯五度、纯八度同属完全协和音程。',
    },
  ],
}

export const INTERVAL_METHOD_LEVEL: TheoryLevel = {
  id: 'theory-interval-method-01',
  chapter: '音程',
  index: 8,
  title: '音程的构成与识别',
  knowledgePoint: 'C-08 音程构成法',
  concept: {
    definition:
      '构成音程指给定根音和音程名称，写出上方音；识别音程指给定两音，判断度数与性质。两步都靠「先数度数、再定性质」。',
    points: [
      '数度数：把两音都当作音阶级数，从根音数到冠音（含首尾）得到度数。',
      '定性质：用半音数对照——大二度 2 个半音、小三度 3 个、纯四度 5 个、纯五度 7 个、大六度 9 个、大七度 11 个、纯八度 12 个。',
      '构成时先写自然音程，再按需要升降冠音调整性质。',
      '识别时注意同音异名（如升 C 与降 D）会让度数不同而音响相同。',
    ],
    example:
      '要构成 F 上方的纯五度：先数 F 到 C 是五度，F 到 C 的半音数为 7，正好是纯五度。',
    pitfalls: [
      '只数半音不数度数：半音数相同但度数可能不同（增四度与减五度都是 6 个半音）。',
      '忽略同音异名：升 C 到 F 与降 D 到 F 的度数不同。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '识别音程的第一步是？',
      options: ['数半音', '数度数', '看调号', '看拍号'],
      answer: 1,
      explanation: '先数两音之间的音阶级数得到度数，再用半音数定性质。',
    },
    {
      id: 'q2',
      prompt: '纯五度包含几个半音？',
      options: ['5 个', '6 个', '7 个', '8 个'],
      answer: 2,
      explanation: '纯五度为 7 个半音；纯四度是 5 个，增四度与减五度是 6 个。',
    },
    {
      id: 'q3',
      prompt: 'F 上方的纯五度是哪个音？',
      options: ['B', 'C', 'D', '降 B'],
      answer: 1,
      explanation: 'F 到 C 是五度，半音数 7，正好构成纯五度。',
    },
    {
      id: 'q4',
      prompt: '增四度与减五度的半音数分别是？',
      options: ['都是 6 个', '4 和 5 个', '6 和 7 个', '5 和 6 个'],
      answer: 0,
      explanation: '两者都是 6 个半音（三全音），但度数不同，属于同音异名的典型陷阱。',
    },
    {
      id: 'q5',
      prompt: '大三度包含几个半音？',
      options: ['3 个', '4 个', '5 个', '6 个'],
      answer: 1,
      explanation: '大三度为 4 个半音，小三度为 3 个半音。',
    },
  ],
}

export const SECONDARY_CHORD_LEVEL: TheoryLevel = {
  id: 'theory-secondary-chord-01',
  chapter: '和弦',
  index: 5,
  title: '副三和弦与副属和弦',
  knowledgePoint: 'D-05 副三和弦与副属和弦',
  concept: {
    definition:
      '自然大调的 I、IV、V 级为正三和弦，其他调内级数构成副三和弦；副属和弦将非主级暂时视为主音，以该音上方纯五度为根音构成属和弦。',
    points: [
      '自然大调 I、IV、V 为大三和弦，ii、iii、vi 为小三和弦，vii° 为减三和弦。',
      'V/x 表示指向 x 级的副属三和弦，V⁷/x 表示副属七和弦；例如 C 大调 V/V 为 D–F♯–A，V⁷/V 还含 C。',
      '副属和弦常解决到它指向的那一级，制造短暂的离调感。',
      '副属和弦可短暂强调其他级；是否形成转调还要看新调中心是否确立。',
    ],
    example:
      'C 大调中 V/V 是 D 大三和弦，解决到 G（V 级），形成短暂的向属方向的离调。',
    pitfalls: [
      '仅凭一个副属和弦便下结论说已转调：还要检查后续是否确立新调。',
      '记错 V/V 的音：在 C 大调里是 D 大三和弦，不是 D 小三和弦。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '自然大调中 ii、iii、vi 级三和弦均是什么性质？',
      options: ['大三和弦', '小三和弦', '减三和弦', '增三和弦'],
      answer: 1,
      explanation: '大调 II、III、VI 级上的三和弦都是小三和弦，VII 级是减三和弦。',
    },
    {
      id: 'q2',
      prompt: 'V/V 表示暂时以原调哪一级为主音？',
      options: [
        'I 级',
        'V 级',
        'II 级',
        'VI 级',
      ],
      answer: 1,
      explanation: '斜线后的 V 是临时主音所在级数；以 C 大调为例，D–F♯–A 指向 G（V 级）。',
    },
    {
      id: 'q3',
      prompt: 'C 大调中 V/V 是哪个和弦？',
      options: ['D 大三和弦', 'D 小三和弦', 'G 大三和弦', 'A 小三和弦'],
      answer: 0,
      explanation: '以 G（V 级）为临时主音，其上方五度是 D，构成 D 大三和弦。',
    },
    {
      id: 'q4',
      prompt: '副属和弦短暂强调某一级后立即回到原调，未确立新调，这属于什么？',
      options: ['转调', '离调', '移调', '无变化'],
      answer: 1,
      explanation: '在本题条件下只是短暂强调其他级，未确立新调中心，因此属于离调。',
    },
    {
      id: 'q5',
      prompt: '大调中 VII 级上的三和弦是什么性质？',
      options: ['大三和弦', '小三和弦', '减三和弦', '增三和弦'],
      answer: 2,
      explanation: '大调 VII 级三和弦由导音、上主音、下属音构成，是减三和弦。',
    },
  ],
}

export const NONCHORD_TONE_LEVEL: TheoryLevel = {
  id: 'theory-nonchord-tone-01',
  chapter: '和弦',
  index: 6,
  title: '和弦外音',
  knowledgePoint: 'D-06 和弦外音',
  concept: {
    definition:
      '和弦外音是不属于当前和弦的音，用来装饰旋律、连接和弦，按进行方式分为经过音、辅助音、倚音、延留音、先现音等。',
    points: [
      '经过音：在两个不同和弦音之间级进经过，填充三度跳进。',
      '辅助音：从和弦音级进到外音，再反向级进返回原和弦音。',
      '倚音：本课讨论典型强拍倚音，由跳进到达，再反向级进解决至和弦音。',
      '延留音：前一和弦音保持至下一和弦，成为外音后下行级进解决，不必跨小节。',
      '先现音：弱拍上提前出现下一个和弦的音。',
    ],
    example:
      'C 大三和弦持续时，旋律 C–D–C 中的 D 是辅助音。',
    pitfalls: [
      '把所有非和弦音都叫经过音：辅助音、倚音、延留音的进行方式各不相同。',
      '忽略强弱拍：倚音与延留音都强调强拍位置。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '在两个不同和弦音之间级进经过的外音叫什么？',
      options: ['辅助音', '经过音', '倚音', '先现音'],
      answer: 1,
      explanation: '经过音填充两个和弦音之间的级进过程。',
    },
    {
      id: 'q2',
      prompt: '从和弦音级进至外音，再反向级进返回同一个和弦音，这是什么外音？',
      options: ['经过音', '辅助音', '延留音', '倚音'],
      answer: 1,
      explanation: '辅助音围绕同一个和弦音做上下级进的往返。',
    },
    {
      id: 'q3',
      prompt: '强拍上的和弦外音由跳进到达，随后反向级进解决至和弦音。按本课分类属于什么？',
      options: ['倚音', '经过音', '先现音', '辅助音'],
      answer: 0,
      explanation: '典型倚音由跳进到达，再反向级进解决；经过音和辅助音从级进到达，因此不符合题设。',
    },
    {
      id: 'q4',
      prompt: '前一和弦音保持到下一和弦，成为外音后下行级进解决，这叫什么？',
      options: ['延留音', '先现音', '辅助音', '经过音'],
      answer: 0,
      explanation: '延留音保持原来的音高，在新和弦上成为外音，再下行级进解决。',
    },
    {
      id: 'q5',
      prompt: '在弱拍上提前出现下一个和弦的音，叫什么？',
      options: ['倚音', '延留音', '先现音', '经过音'],
      answer: 2,
      explanation: '先现音提前预示下一个和弦的音，通常出现在弱拍。',
    },
  ],
}

export const INVERSION_BASS_LEVEL: TheoryLevel = {
  id: 'theory-inversion-bass-01',
  chapter: '和弦',
  index: 7,
  title: '转位与低音位置',
  knowledgePoint: 'D-07 转位与低音',
  concept: {
    definition:
      '和弦的转位由最低音决定：根音在低音为原位，三音在低音为第一转位，五音在低音为第二转位。',
    points: [
      '三和弦：原位（根音低音）、第一转位（三音低音，记 6）、第二转位（五音低音，记 6/4）。',
      '七和弦：原位（7）、第一转位（6/5）、第二转位（4/3）、第三转位（2）。',
      '转位不改变和弦的构成音与性质，只改变低音与音响稳定度。',
      '原位最稳定，转位常用于连接更平滑的低音线条。',
    ],
    example:
      'C 大三和弦原位是 C-E-G；第一转位是 E-G-C；第二转位是 G-C-E。',
    pitfalls: [
      '把转位当成换和弦：构成音没变，只是低音不同。',
      '记错标记：三和弦第一转位是 6，不是 6/4。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '三和弦的第一转位以哪个音为低音？',
      options: ['根音', '三音', '五音', '七音'],
      answer: 1,
      explanation: '第一转位把三音放在低音位置。',
    },
    {
      id: 'q2',
      prompt: '三和弦第二转位的数字标记是？',
      options: ['6', '6/4', '4/3', '2'],
      answer: 1,
      explanation: '三和弦第二转位记作 6/4；第一转位记作 6。',
    },
    {
      id: 'q3',
      prompt: 'C 大三和弦的第一转位排列是？',
      options: ['C-E-G', 'E-G-C', 'G-C-E', 'G-E-C'],
      answer: 1,
      explanation: '第一转位以三音 E 为低音，向上排列为 E-G-C。',
    },
    {
      id: 'q4',
      prompt: '七和弦的第三转位以哪个音为低音？',
      options: ['根音', '三音', '五音', '七音'],
      answer: 3,
      explanation: '七和弦第三转位（记 2）以七音为低音。',
    },
    {
      id: 'q5',
      prompt: '和弦转位会改变什么？',
      options: ['构成音', '和弦性质', '低音位置与稳定度', '调性'],
      answer: 2,
      explanation: '转位只改变低音与音响稳定度，构成音与性质不变。',
    },
  ],
}

export const CHORD_EAR_LEVEL: TheoryLevel = {
  id: 'theory-chord-ear-01',
  chapter: '和弦',
  index: 8,
  title: '和弦的听辨要点',
  knowledgePoint: 'D-08 和弦听辨',
  concept: {
    definition:
      '和弦听辨先判断是协和还是不协和，再判断三和弦还是七和弦，最后定位性质（大、小、减、增）。',
    points: [
      '大三和弦明亮稳定；小三和弦柔和偏暗，两者都属协和。',
      '减三和弦紧张不稳定，需要解决；增三和弦更加扩张、不稳定。',
      '七和弦中属七（大小七）最常用，带有强烈的解决倾向。',
      '听辨顺序：先听整体色彩 → 数音数（3 个还是 4 个）→ 再定性质。',
    ],
    example:
      '听到明亮、稳定的三个音，多为大三和弦；听到柔和偏暗的三个音，多为小三和弦。',
    pitfalls: [
      '把大三和弦和小三和弦听反：明亮是大三，柔和是小三。',
      '忽略音数：七和弦有 4 个音，比三和弦更「厚」。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '听辨和弦时，第一步通常判断什么？',
      options: ['调性', '协和还是不协和', '拍号', '速度'],
      answer: 1,
      explanation: '先判断整体色彩（协和/不协和），再判断音数与性质。',
    },
    {
      id: 'q2',
      prompt: '大三和弦的听感通常是？',
      options: ['明亮稳定', '柔和偏暗', '紧张刺耳', '空洞'],
      answer: 0,
      explanation: '大三和弦明亮、稳定，是最常见的协和和弦。',
    },
    {
      id: 'q3',
      prompt: '小三和弦的听感通常是？',
      options: ['明亮', '柔和偏暗', '极度紧张', '无色彩'],
      answer: 1,
      explanation: '小三和弦比大三和弦柔和、偏暗。',
    },
    {
      id: 'q4',
      prompt: '七和弦与三和弦最主要的区别是？',
      options: ['音数不同（4 个音）', '拍号不同', '速度不同', '调号不同'],
      answer: 0,
      explanation: '七和弦由 4 个音构成，三和弦只有 3 个音。',
    },
    {
      id: 'q5',
      prompt: '哪个三和弦的根音与五音构成减五度？',
      options: ['大三和弦', '小三和弦', '减三和弦', '增三和弦'],
      answer: 2,
      explanation: '减三和弦由两个小三度叠置，根音到五音为减五度（6 个半音）；增三和弦的根音到五音为增五度。',
    },
  ],
}

export const HARMONIC_MINOR_LEVEL: TheoryLevel = {
  id: 'theory-harmonic-minor-01',
  chapter: '调式',
  index: 5,
  title: '和声大调与旋律小调',
  knowledgePoint: 'E-05 和声大调与旋律小调',
  concept: {
    definition:
      '和声大调在自然大调基础上降低 VI 级；和声小调升高自然小调 VII 级；传统旋律小调上行升高 VI、VII 级，下行恢复自然小调。',
    points: [
      '和声大调：降低自然大调 VI 级，例如 C 和声大调中的 A♭；V–降 VI 为小二度，降 VI–VII 为增二度。',
      '和声小调：小调音阶升高 VII 级，形成导音，是最常用的小调形式。',
      '旋律小调：上行升高 VI、VII 级，下行还原为自然小调，避免和声小调中的增二度。',
      '和声小调的 VI 级与 VII 级之间是增二度，是其特征音程。',
    ],
    example:
      'A 和声小调为 A B C D E F 升 G A，其中 F 到升 G 是增二度。',
    pitfalls: [
      '把三种小调混为一谈：自然、和声、旋律的升降规则不同。',
      '以为旋律小调上下行完全相同：下行要还原 VI、VII 级。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '和声小调是在自然小调基础上？',
      options: ['升高第七级', '降低第七级', '升高第六级', '降低第六级'],
      answer: 0,
      explanation: '和声小调升高第七级形成导音，是最常用的小调形式。',
    },
    {
      id: 'q2',
      prompt: '旋律小调上行的变化是？',
      options: ['升高第六、第七级', '降低第六、第七级', '只升高第七级', '不变化'],
      answer: 0,
      explanation: '旋律小调上行升高第六、七级，下行时还原。',
    },
    {
      id: 'q3',
      prompt: '和声小调的特征音程是？',
      options: ['增二度', '减五度', '大六度', '纯四度'],
      answer: 0,
      explanation: '和声小调第六级与第七级之间形成增二度，是其标志性音程。',
    },
    {
      id: 'q4',
      prompt: '和声大调是在大调基础上？',
      options: ['升高第六级', '降低第六级', '升高第七级', '降低第三级'],
      answer: 1,
      explanation: '和声大调降低自然大调第六级。例如 C 和声大调的 A♭ 与 B 相距增二度，G 与 A♭ 相距小二度。',
    },
    {
      id: 'q5',
      prompt: '旋律小调下行时通常？',
      options: ['保持升高', '还原第六、第七级', '继续升高', '全部降低'],
      answer: 1,
      explanation: '旋律小调下行还原第六、七级，回到自然小调形态。',
    },
  ],
}

export const CHURCH_MODE_LEVEL: TheoryLevel = {
  id: 'theory-church-mode-01',
  chapter: '调式',
  index: 6,
  title: '七种自然音阶调式（现代用法）',
  knowledgePoint: 'E-06 中古调式',
  concept: {
    definition:
      '本课介绍现代用法中的七种自然音阶调式：将自然大调音列的各级轮流作为主音。它不同于历史上中世纪的八种教会调式分类。',
    points: [
      '七种调式：伊奥尼亚（同大调）、多利亚、弗里几亚、利底亚、混合利底亚、爱奥利亚（同自然小调）、洛克里亚。',
      '多利亚是小调色彩但第六级升高，听感略带明亮。',
      '利底亚的特征是升高第四级，色彩明亮飘逸。',
      '混合利底亚的特征是降低第七级，常带民谣、摇滚味道。',
    ],
    example:
      'D 多利亚为 D E F G A B C D，与 D 自然小调相比第六级 B 是升高的。',
    pitfalls: [
      '把多利亚当自然小调：多利亚第六级升高。',
      '混淆利底亚与混合利底亚：前者升四级，后者降七级。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '将自然大调音列的各级轮流作为主音，可以得到几种不同的自然音阶调式？',
      options: ['五种', '六种', '七种', '八种'],
      answer: 2,
      explanation: '现代自然音阶调式共七种，对应自然大调音列的七个主音位置；本题不问中世纪八调体系。',
    },
    {
      id: 'q2',
      prompt: '与自然大调音阶完全相同的是哪种调式？',
      options: ['多利亚', '伊奥尼亚', '利底亚', '混合利底亚'],
      answer: 1,
      explanation: '伊奥尼亚调式即自然大调。',
    },
    {
      id: 'q3',
      prompt: '与同主音自然大调相比，利底亚调式的特征变化是？',
      options: ['升高第四级', '降低第七级', '升高第六级', '降低第三级'],
      answer: 0,
      explanation: '利底亚升高第四级，色彩明亮飘逸。',
    },
    {
      id: 'q4',
      prompt: '与同主音自然大调相比，混合利底亚调式的特征变化是？',
      options: ['升高第四级', '降低第七级', '升高第六级', '降低第二级'],
      answer: 1,
      explanation: '混合利底亚降低第七级，常用于民谣与摇滚。',
    },
    {
      id: 'q5',
      prompt: '多利亚调式与自然小调的区别是？',
      options: ['第六级升高', '第七级升高', '第三级升高', '完全相同'],
      answer: 0,
      explanation: '多利亚是小调色彩，但第六级比自然小调高半音。',
    },
  ],
}

export const PENTATONIC_MODULATION_LEVEL: TheoryLevel = {
  id: 'theory-pentatonic-modulation-01',
  chapter: '调式',
  index: 7,
  title: '五声调式与转调',
  knowledgePoint: 'E-07 五声调式与转调',
  concept: {
    definition:
      '五声调式由宫、商、角、徵、羽五个正音构成，同宫系统的不同主音构成不同调式；改变宫音会改变宫系统，是否转调还需判断新的调性中心是否确立。',
    points: [
      '五种五声调式：宫调式、商调式、角调式、徵调式、羽调式，区别在主音不同。',
      '宫调式以宫为主音，羽调式以羽为主音；听感可作辅助，不能代替音列和主音分析。',
      '换宫系统时，宫音和五个正音的集合会改变；同宫系统换主音与改变宫系统是两种不同情形。',
      '加入一个偏音可扩成六声音阶；同时加入清角与变宫构成七声清乐音阶。',
    ],
    example:
      'C 宫系统为 C D E G A；若以 A 为主音则为羽调式，音相同而主音不同。',
    pitfalls: [
      '把「同宫系统」当成「同一调式」：音相同但主音不同就是不同调式。',
      '只发现宫音变化就断定已转调：还应结合主音重心及后续乐句。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '五种五声调式的区别主要在于？',
      options: ['主音不同', '音的数量不同', '拍号不同', '速度不同'],
      answer: 0,
      explanation: '同一组五声音阶，主音落在不同音上就形成不同调式。',
    },
    {
      id: 'q2',
      prompt: 'G 宫系统中，E、G、A、B、D 五个正音以 E 为主音，属于哪类五声调式？',
      options: ['宫调式', '商调式', '徵调式', '羽调式'],
      answer: 3,
      explanation: 'G 宫系统的正音为 G、A、B、D、E；E 是羽，以 E 为主音即 E 羽调式。',
    },
    {
      id: 'q3',
      prompt: '将 C 宫系统的五个正音整体上移纯五度，新的宫音是什么？',
      options: ['F', 'G', 'D', 'A'],
      answer: 1,
      explanation: 'C 上移纯五度到 G，五个正音相应变为 G、A、B、D、E；这一移调题不要求判断实际乐曲是否完成转调。',
    },
    {
      id: 'q4',
      prompt: 'C 宫系统中以 A 为主音的调式是？',
      options: ['宫调式', '徵调式', '羽调式', '角调式'],
      answer: 2,
      explanation: 'C 宫系统中 A 为羽音，以 A 为主音即羽调式。',
    },
    {
      id: 'q5',
      prompt: '五个正音同时加入清角与变宫，按中国民族调式分类构成哪种音阶？',
      options: ['七声清乐音阶', '六声音阶', '七声雅乐音阶', '七声燕乐音阶'],
      answer: 0,
      explanation: '清乐音阶包含五个正音加清角、变宫。只加入其中一个偏音才是六声音阶。',
    },
  ],
}

export const TONAL_ANALYSIS_LEVEL: TheoryLevel = {
  id: 'theory-tonal-analysis-01',
  chapter: '调式',
  index: 8,
  title: '调性分析入门',
  knowledgePoint: 'E-08 调性分析',
  concept: {
    definition:
      '调性分析是从调号、主音位置、终止式与临时记号判断乐曲的调与调式，是乐理综合运用的核心题型。',
    points: [
      '先看调号确定可能的调：一个升号可能是 G 大调或 e 小调。',
      '再看结束音与终止和弦：结束在主音上的多半是该调。',
      '看临时记号：小调升 VII 级可出现在和声小调或上行旋律小调，需进一步检查 VI 级及进行方向。',
      '看旋律骨干音：五声性旋律应确定宫音系统与稳定主音，两者结合判断调式。',
    ],
    example:
      '一个升号、稳定终止于 E，且多次上行 C–D♯–E，支持 e 和声小调的判断。',
    pitfalls: [
      '只看调号就下结论：关系大小调可共用调号，例如 G 大调与 e 小调；还要判断稳定主音。同主音大小调调号通常不同。',
      '只凭升 VII 级就区分和声小调与旋律小调：还需要观察 VI 级与进行方向。',
    ],
  },
  questions: [
    {
      id: 'q1',
      prompt: '调性分析通常先看什么？',
      options: ['速度标记', '调号', '拍号', '力度记号'],
      answer: 1,
      explanation: '调号先缩小范围，再结合结束音与临时记号确定。',
    },
    {
      id: 'q2',
      prompt: '一个升号的调号可能是？',
      options: ['C 大调或 a 小调', 'G 大调或 e 小调', 'D 大调或 b 小调', 'F 大调或 d 小调'],
      answer: 1,
      explanation: '一个升号对应 G 大调及其关系小调 e 小调。',
    },
    {
      id: 'q3',
      prompt: '判断大小调最关键的线索之一是？',
      options: ['结束音', '速度', '力度', '演奏人数'],
      answer: 0,
      explanation: '乐曲通常结束在主音上，是判断调式的重要依据。',
    },
    {
      id: 'q4',
      prompt: '以 A 为稳定主音的传统小调旋律，反复出现上行 F–G♯–A，最支持哪种小调形态？',
      options: ['A 自然小调', 'A 和声小调', 'A 旋律小调的典型上行', 'A 自然大调'],
      answer: 1,
      explanation: 'F 是自然 VI 级，G♯ 是升高的 VII 级；二者形成增二度，支持 A 和声小调。典型上行旋律小调还会升高 F 为 F♯。',
    },
    {
      id: 'q5',
      prompt: '五声性旋律的调式判断需要结合哪两个因素？',
      options: ['宫音系统与稳定主音', '拍号与速度', '力度与音色', '音域与音量'],
      answer: 0,
      explanation: '宫音决定宫系统，稳定主音决定宫、商、角、徵、羽中的调式类型。例如 C 宫系统可以构成 D 商调式或 A 羽调式。',
    },
  ],
}

export const THEORY_LEVELS: readonly TheoryLevel[] = [
  NOTATION_LEVEL,
  VALUE_LEVEL,
  EXPRESSION_LEVEL,
  PITCH_NAMES_LEVEL,
  LEDGER_LEVEL,
  ACCIDENTAL_LEVEL,
  ORNAMENT_LEVEL,
  NUMBERED_LEVEL,
  RHYTHM_LEVEL,
  SYNC_LEVEL,
  METER_GROUP_LEVEL,
  DANCE_LEVEL,
  DOTTED_LEVEL,
  TUPLET_LEVEL,
  TEMPO_LEVEL,
  ANACRUSIS_LEVEL,
  INTERVAL_LEVEL,
  INTERVAL_DEEP_LEVEL,
  BUILD_INTERVAL_LEVEL,
  RESOLUTION_LEVEL,
  NATURAL_INTERVAL_LEVEL,
  COMPOUND_INTERVAL_LEVEL,
  CONSONANCE_LEVEL,
  INTERVAL_METHOD_LEVEL,
  CHORD_LEVEL,
  SEVENTH_LEVEL,
  FUNCTION_LEVEL,
  CADENCE_LEVEL,
  SECONDARY_CHORD_LEVEL,
  NONCHORD_TONE_LEVEL,
  INVERSION_BASS_LEVEL,
  CHORD_EAR_LEVEL,
  MODE_LEVEL,
  KEY_LEVEL,
  PENTATONIC_LEVEL,
  KEY_RELATION_LEVEL,
  HARMONIC_MINOR_LEVEL,
  CHURCH_MODE_LEVEL,
  PENTATONIC_MODULATION_LEVEL,
  TONAL_ANALYSIS_LEVEL,
]

/** 内置知识点 + 用户导入的关卡。 */
export function allLevels(): TheoryLevel[] {
  return [...THEORY_LEVELS, ...loadCustomLevels()]
}

export function findLevel(levelId: string | undefined): TheoryLevel | null {
  if (!levelId) return null
  return allLevels().find(level => level.id === levelId) ?? null
}

/** 学习闭环：按内置顺序找下一关；最后一关或导入关卡返回 null。 */
export function nextLevel(levelId: string): TheoryLevel | null {
  const index = THEORY_LEVELS.findIndex(level => level.id === levelId)
  if (index < 0 || index + 1 >= THEORY_LEVELS.length) return null
  return THEORY_LEVELS[index + 1]
}
