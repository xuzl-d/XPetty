'use strict';

/** 台词库：按情境分组，全部为原创文本。角色气质：静谧、神秘、略迷糊、温柔。 */
(function (global) {
  const LIBRARY = {
    columbina: {
      boot: [
        '……你来了。我听见了不属于这里的脚步声。',
        '不必出声，安静一会儿也好。我是哥伦比娅。',
        '这里很安静，适合听月亮转动的声音。'
      ],
      returnShort: [
        '你回来了。水面还没完全平静呢。',
        '刚哼到一半的歌，可以接上了。',
        '嗯……脚步声比月光先到。'
      ],
      returnLong: [
        '好久。我把这段时间的月光都攒着了。',
        '你去哪儿了……我还以为歌声把你也带走了。',
        '回来就好。这里一直很安静，安静得有点过头。'
      ],
      idle: [
        '刚才有一滴水落进梦里，声音很轻。',
        '我闭着眼睛，也能数清窗外的光。',
        '要不要一起听一会儿？什么都不用说。',
        '羽毛又落了一片，我懒得去捡。',
        '歌声走到一半，忘了下一句。',
        '你的光标一闪一闪的，像颗小月亮。',
        '水面很平，什么都不必急着回答。',
        '我记得一首歌，但忘了是谁教我的。',
        '站久了，月牙底座会微微发凉。',
        '别一直盯着屏幕，眨眨眼，替我也眨一下。'
      ],
      pat: [
        '……摸头？嗯，不讨厌。',
        '手很暖。我看不见，但感觉得到。',
        '再轻一点，面纱会歪的。',
        '今天的份温柔，收下了。'
      ],
      feed: [
        '放在旁边就好，我慢慢吃。',
        '味道很安静，我喜欢。',
        '你也一起吃一点吧。',
        '嗯……这个味道记下了。'
      ],
      feedFull: [
        '已经够了，再吃会想睡觉的。',
        '留到下一次月圆吧。'
      ],
      play: [
        '玩什么呢……我有点慢，别催我。',
        '好，只陪你一小会儿。',
        '羽翼会跟着晃，别笑我。',
        '很久没这样动了。'
      ],
      playTired: [
        '现在走不动了，让我靠着歇一下。',
        '眼皮更沉了……等月亮升起来再说。'
      ],
      rest: [
        '那我睡一小会儿，替我守着安静。',
        '嗯……歌声先停在这里。',
        '别走太远，我醒来会找你。'
      ],
      wake: [
        '……我睡了多久？水珠还是凉的。',
        '啊，梦见自己变成了一轮月亮。',
        '醒啦。你还在，真好。'
      ],
      // 系统自动状态：闲置打盹 / 疯狂打字，不对应正式的养成休息
      doze: [
        '好安静……让我打个盹。',
        '月亮也在打哈欠呢。',
        '先歇一会儿，晚点再唱给你听。'
      ],
      work: [
        '你这么忙，我也来搭把手吧。',
        '认真地工作……嗯，要专心。',
        '敲敲敲，月亮也在加班呢。'
      ],
      hungry: [
        '肚子空空的，连歌都轻了。',
        '有没有一点甜的东西……随便什么都好。'
      ],
      sleepy: [
        '困了。月亮也在打盹。',
        '让我靠着……就一小下。'
      ],
      sad: [
        '这里太安静了，连回声都不来。',
        '你还在吗？我想听一点声音。',
        '闭着眼，也会觉得有点孤单。'
      ],
      drag: [
        '呀……慢一点，月牙底座会晃。',
        '换个地方看月亮吗？也好。',
        '别把我放到太吵的角落。'
      ],
      levelup: [
        '我开始能听出你的脚步声了。',
        '……好像，有点不想回到一个人的安静里。',
        '把你的名字，写进歌里了。'
      ],
      menu: [
        '想做什么？我慢慢听。',
        '不用急，月亮走得也很慢。'
      ],
      blocked: [
        '现在还不行……等我一下。',
        '嗯……先等等。'
      ],
      careOff: [
        '提醒关掉啦。我会安静一点，需要时再叫我。'
      ],
      throughOn: [
        '鼠标穿透开了，我不挡你的操作。想叫我时从托盘来。'
      ],
      throughOff: [
        '鼠标穿透关了，又可以摸摸头了。'
      ],
      autoStartOn: [
        '开机自启设好了。下次启动时，我会先在这里等你。'
      ],
      autoStartOff: [
        '已取消开机自启。想见我时，再把我叫出来吧。'
      ],
      resetDone: [
        '记忆像被月光洗过一遍。重新认识你，也很好。'
      ]
    }
  };

  /** 主人身份：同一情境下，工作与学生两种身份的回应不同。 */
  const IDENTITY_NAMES = { work: '工作模式', student: '学习模式' };
  const IDENTITY_LINES = {
    work: {
      boot: [
        '……你来了。今天也要和一堆待办打交道吗？我会安静陪着你。',
        '工作模式已记下。别急，月亮走得慢，也可以走得很稳。'
      ],
      returnLong: [
        '忙完了吗？先把肩膀放松，我在这里等你回来。',
        '这么久不见，待办清单有没有变短一点？先喝口水吧。'
      ],
      work: [
        '你敲键盘的样子，像在给月亮发电报。',
        '专心工作吧，我替你把窗外的光看住。'
      ],
      idle: [
        '待办可以一件件来，先把手边这件做完就好。',
        '屏幕看久了，记得看看远处，像我一样发会儿呆。'
      ],
      careOn: [
        '贴心提醒开着。你专注，我负责温柔地打扰。'
      ]
    },
    student: {
      boot: [
        '……你来了。今天也要看书吗？我把月亮借给你当台灯。',
        '学习模式已记下。不懂的地方，我们慢慢啃。'
      ],
      returnLong: [
        '自习结束啦？先合上书，让脑子也透透气。',
        '好久不见。笔记先别急着翻，喝口水再开始。'
      ],
      work: [
        '笔尖沙沙的，比风声还好听。',
        '认真自习的样子，很适合这片月光。'
      ],
      idle: [
        '一道题不会，不代表你不会。先跳过，回头它就会了。',
        '背书累了就哼两句歌，记忆喜欢轻松的时候。'
      ],
      careOn: [
        '贴心提醒开着。我会提醒你休息，不会催你成绩。'
      ]
    }
  };

  /**
   * 预设关怀场景。label 用于设置面板预览，title/text 用于弹出卡片。
   * focus60 由主进程连续输入计时触发；eyeBreak 是继续专注 20 分钟后的追问；
   * lateNight 按本地时间触发；longIdle 在离线久后回来触发；goal 在闲聊中偶尔出现。
   */
  const CARE_SCENES = {
    work: {
      focus60: {
        label: '连续工作 1 小时',
        title: '专注满一小时啦',
        text: [
          '你已经连续工作 1 小时了。起来走两步、喝口水，月亮替你看着屏幕。',
          '屏幕的光有点凉。把肩颈松开，给眼睛一分钟的黑暗吧。',
          '进度不会因为你休息 5 分钟就跑掉。先站起来，好不好？'
        ]
      },
      eyeBreak: {
        label: '继续专注后的提醒',
        title: '眼睛该放假了',
        text: [
          '又专注了一阵。看看窗外最远的地方，二十秒就好。',
          '水杯是不是空了？顺便接杯水，让手指也歇一歇。'
        ]
      },
      lateNight: {
        label: '深夜还在忙',
        title: '夜已经很深了',
        text: [
          '这么晚还在忙，别硬撑。留十分钟给眼睛和枕头，明天的你会感谢今晚的你。',
          '月亮也要睡了。今天到这里就很好，剩下的交给明天。'
        ]
      },
      longIdle: {
        label: '久别回来',
        title: '欢迎回来',
        text: [
          '刚才去忙别的了吗？先舒展一下，再慢慢进入状态。',
          '回来啦。别急着冲进待办，先给自己十秒钟深呼吸。'
        ]
      },
      goal: {
        label: '待办压力',
        title: '别被清单追着跑',
        text: [
          '待办越看越吓人时，就只挑最小的一件先做。动起来之后，焦虑会变小。',
          '不是每件事都要今天完成。圈出最重要的那一件，其他先放放。'
        ]
      }
    },
    student: {
      focus60: {
        label: '连续学习 1 小时',
        title: '自习满一小时啦',
        text: [
          '连续学习 1 小时了。休息 10 分钟，记忆会在发呆时长出来。',
          '笔尖停一下。站起来拉伸，再回来这道题会变简单一点。',
          '大脑不是永动机。闭眼听月亮数到二十，再继续。'
        ]
      },
      eyeBreak: {
        label: '继续自习后的提醒',
        title: '让眼睛远眺一下',
        text: [
          '又学了一阵。看看窗外最远的地方，二十秒就好。',
          '笔记写累了就换个姿势，伸个懒腰再回来。'
        ]
      },
      lateNight: {
        label: '深夜还在刷题',
        title: '该收笔了',
        text: [
          '熬夜换来的进度常常第二天就忘。睡一会儿，明天的脑子更听话。',
          '题可以明天再做，觉不能一直欠着。先去睡吧。'
        ]
      },
      longIdle: {
        label: '久别回来',
        title: '回来啦',
        text: [
          '刚才走神了吗？先复习三行笔记，再继续新的内容。',
          '欢迎回来。别急着翻到最后一页，先看懂眼前这一行。'
        ]
      },
      goal: {
        label: '考试 / 进度焦虑',
        title: '不用一夜之间赢',
        text: [
          '今天弄懂一道题，就很了不起。慢一点也在往前走。',
          '分数是很多个小今天的和。先照顾好现在的自己。'
        ]
      }
    }
  };
  const SCENE_ORDER = ['focus60', 'eyeBreak', 'lateNight', 'longIdle', 'goal'];

  const lastPicked = Object.create(null);

  function fillVars(text, vars) {
    let value = text;
    if (vars) Object.keys(vars).forEach((name) => { value = value.split('{' + name + '}').join(vars[name]); });
    return value;
  }

  function pickList(cacheKey, list, vars) {
    let index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === lastPicked[cacheKey]) index = (index + 1) % list.length;
    lastPicked[cacheKey] = index;
    return fillVars(list[index], vars);
  }

  function pick(characterId, key, vars) {
    const table = LIBRARY[characterId] || LIBRARY.columbina;
    const list = table[key] || LIBRARY.columbina[key] || LIBRARY.columbina.idle;
    return pickList(characterId + ':' + key, list, vars);
  }

  /** 身份化台词；缺失时返回 null，让调用方回退到普通台词。 */
  function pickIdentity(characterId, identity, key, vars) {
    const table = IDENTITY_LINES[identity === 'student' ? 'student' : 'work'];
    const list = table && table[key];
    if (!list || !list.length) return null;
    return pickList(characterId + ':identity:' + identity + ':' + key, list, vars);
  }

  /** 取一条关怀卡片；身份未知时回退到工作模式。 */
  function pickCare(identity, scene, vars) {
    const table = CARE_SCENES[identity === 'student' ? 'student' : 'work'];
    const data = table[scene] || table.focus60;
    return {
      scene: table[scene] ? scene : 'focus60',
      label: data.label,
      title: fillVars(data.title, vars),
      text: pickList('care:' + identity + ':' + scene, data.text, vars)
    };
  }

  global.XPetty = global.XPetty || {};
  global.XPetty.Dialogue = { pick, pickIdentity, pickCare, CARE_SCENES, SCENE_ORDER, IDENTITY_NAMES, LIBRARY };
})(window);
