(function (RPG) {
  'use strict';

  RPG.data = RPG.data || {};
  RPG.skills = RPG.skills || {};

  // 7 系專屬 18px 線條 SVG 圖示（用於戰鬥 HUD 技能欄與簡潔狀態標示）
  const SKILL_SVGS = {
    whirlwind: '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/></svg>',
    flame:     '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    frost:     '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M12 2v20"/><path d="M2 12h20"/><path d="m4.93 4.93 14.14 14.14"/><path d="m19.07 4.93-14.14 14.14"/></svg>',
    lightning: '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    wind:      '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>',
    poison:    '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/><circle cx="10" cy="14" r="1"/><circle cx="14" cy="15" r="1.2"/></svg>',
    earth:     '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><polygon points="12 2 20 7 20 17 12 22 4 17 4 7 12 2"/><polyline points="4 7 12 12 20 7"/><line x1="12" y1="22" x2="12" y2="12"/></svg>'
  };

  const SKILL_COLORS = {
    whirlwind: '#38bdf8',
    flame:     '#f97316',
    frost:     '#7dd3fc',
    lightning: '#eab308',
    wind:      '#2dd4bf',
    poison:    '#4ade80',
    earth:     '#a8a29e'
  };

  const WHIRLWIND_PICTORIAL = '<circle cx="20" cy="20" r="15" fill="#0c2d48"/><path d="M20 7 A13 13 0 0 1 32 23" stroke="#38bdf8" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M20 33 A13 13 0 0 1 8 17" stroke="#7dd3fc" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="20" cy="20" r="4" fill="#e0f2fe"/>';

  // 6 大元素 × 8 節點（共 48 招）：主幹實線匯集二選一 ＋ 3 條金虛線連攜支線
  RPG.data.SKILL_TREES = {
    flame: {
      key: 'flame', name: '烈焰', subtitle: '遠程轟炸・持續燃燒・爆燃連攜',
      color: '#f97316', bg: '#2b1308', baseCd: 3.5,
      slotKeys: ['f_core', 'f_syn_core', 'f_a2', 'f_syn_a', 'f_b2', 'f_syn_b', 'f_a3', 'f_b3'],
      nodes: {
        f_core: {
          role: 'core', name: '烈焰火球', max: 1, cd: 3.5, reqAll: [],
          desc: '射出遠程火球命中造成火焰傷害並附加 3.5 秒燃燒。',
          pic: '<circle cx="20" cy="20" r="14" fill="#7c2d12"/><path d="M20 7 C26 13 29 17 29 22 A9 9 0 1 1 11 22 C11 17 14 13 20 7 Z" fill="#f97316"/><circle cx="20" cy="23" r="4.5" fill="#fef08a"/>'
        },
        f_syn_core: {
          role: 'synCore', isSynergy: true, name: '毒氣引燃', max: 1, reqAll: ['f_core', 'p_core'],
          desc: '烈焰火球與近距火技命中毒池或中毒敵人時引爆「毒氣爆燃」（1.45× ATK＋35 削韌；距離爆心 ≤110px 會自傷 12% MaxHP）。',
          pic: '<circle cx="20" cy="20" r="15" fill="#14331b"/><circle cx="20" cy="20" r="11" fill="#22c55e" opacity="0.6"/><path d="M20 9 C25 14 27 18 27 22 A7 7 0 1 1 13 22 C13 18 15 14 20 9 Z" fill="#f97316"/><circle cx="20" cy="22" r="3.5" fill="#fef08a"/>'
        },
        f_a2: {
          role: 'passA', name: '熾熱焦土', max: 2, reqAll: ['f_core'],
          desc: '每級擴大火球爆炸範圍與燃燒持續傷害。',
          pic: '<ellipse cx="20" cy="26" rx="14" ry="7" fill="#7c2d12" stroke="#f97316" stroke-width="1.5"/><path d="M12 24 L20 28 L28 23 M18 20 L22 25" stroke="#fde047" stroke-width="2" fill="none"/><circle cx="15" cy="14" r="2" fill="#fb923c"/><circle cx="24" cy="12" r="2" fill="#fde047"/>'
        },
        f_syn_a: {
          role: 'synA', isSynergy: true, name: '熔岩灌注', max: 1, reqAll: ['f_a2', 'e_core'],
          desc: '烈焰技能擊中大地石柱時，將石柱轉化為自動向周圍敵人噴射熔岩彈的「熔岩噴柱」。',
          pic: '<polygon points="12,12 20,8 28,12 28,28 20,32 12,28" fill="#57534e" stroke="#f97316" stroke-width="2"/><path d="M16 14 L20 20 L25 15 M20 20 L18 28" stroke="#fde047" stroke-width="2.2" fill="none"/>'
        },
        f_b2: {
          role: 'passB', name: '爆裂火環', max: 2, reqAll: ['f_core'],
          desc: '每級強化烈焰技能的擊退力道與額外架勢條削韌。',
          pic: '<circle cx="20" cy="20" r="13" fill="none" stroke="#f97316" stroke-width="3.5" stroke-dasharray="8 3"/><circle cx="20" cy="20" r="6" fill="#fde047"/><path d="M20 4 L20 8 M20 32 L20 36 M4 20 L8 20 M32 20 L36 20" stroke="#fb923c" stroke-width="2"/>'
        },
        f_syn_b: {
          role: 'synB', isSynergy: true, name: '熾焰融化', max: 1, reqAll: ['f_b2', 'i_core'],
          desc: '烈焰命中處於凍結或緩速的敵人時觸發「融化」，該次攻擊歸入加算桶獲得 +45% 傷害增幅。',
          pic: '<polygon points="20,6 30,20 20,34 10,20" fill="#38bdf8" opacity="0.45"/><path d="M20 10 C25 16 26 20 26 24 A6 6 0 1 1 14 24 C14 20 15 16 20 10 Z" fill="#f97316"/><circle cx="13" cy="29" r="2.2" fill="#7dd3fc"/><circle cx="27" cy="29" r="2.2" fill="#7dd3fc"/>'
        },
        f_a3: {
          role: 'ultA', isUlt: true, name: '隕石天降', max: 1, cd: 4.5, reqAll: [], reqAny: ['f_a2', 'f_b2'], mutex: 'f_b3',
          desc: '終極質變（二選一）：召喚巨型重擊隕石砸落目標區並留下持續灼燒焦土。',
          pic: '<path d="M8 8 L22 22" stroke="#f97316" stroke-width="7" stroke-linecap="round" opacity="0.5"/><circle cx="24" cy="24" r="9" fill="#ea580c" stroke="#fde047" stroke-width="2"/><circle cx="25" cy="25" r="4" fill="#fffbeb"/>'
        },
        f_b3: {
          role: 'ultB', isUlt: true, name: '熔岩炎環', max: 1, cd: 4.2, reqAll: [], reqAny: ['f_a2', 'f_b2'], mutex: 'f_a3',
          desc: '終極質變（二選一）：以自身為中心爆發高削韌熔岩火環（近距引爆毒池需留意自傷）。',
          pic: '<circle cx="20" cy="20" r="15" fill="#7c2d12" stroke="#fde047" stroke-width="2.5"/><circle cx="20" cy="20" r="9" fill="#ea580c"/><circle cx="20" cy="20" r="4" fill="#fff"/>'
        }
      }
    },

    frost: {
      key: 'frost', name: '寒冰', subtitle: '群體控場・護盾減速・碎冰爆發',
      color: '#7dd3fc', bg: '#0a2233', baseCd: 4.0,
      slotKeys: ['i_core', 'i_syn_core', 'i_a2', 'i_syn_a', 'i_b2', 'i_syn_b', 'i_a3', 'i_b3'],
      nodes: {
        i_core: {
          role: 'core', name: '冰霜新星', max: 1, cd: 4.0, reqAll: [],
          desc: '周身爆發寒冰衝擊，造成傷害並對敵人施加減速與凍結。',
          pic: '<circle cx="20" cy="20" r="14" fill="#0c4a6e"/><path d="M20 7 L20 33 M8 14 L32 26 M32 14 L8 26" stroke="#bae6fd" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="20" r="4" fill="#fff"/>'
        },
        i_syn_core: {
          role: 'synCore', isSynergy: true, name: '碎冰共振', max: 1, reqAll: ['i_core'],
          desc: '使用普攻劈砍、重擊或旋風斬命中凍結目標時，消耗凍結觸發「碎冰斬」（1.15× ATK 固定碎冰＋周圍冰稜濺射）。',
          pic: '<polygon points="20,6 31,20 20,34 9,20" fill="#38bdf8" opacity="0.6"/><path d="M7 28 L33 10" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/><polygon points="28,25 34,28 29,32" fill="#bae6fd"/><polygon points="9,10 14,8 12,14" fill="#e0f2fe"/>'
        },
        i_a2: {
          role: 'passA', name: '冰晶尖刺', max: 2, reqAll: ['i_core'],
          desc: '每級提升寒冰技能傷害、削韌威力並延長凍結持續時間。',
          pic: '<polygon points="20,5 25,22 20,34 15,22" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.4"/><polygon points="11,14 14,24 11,30 8,24" fill="#7dd3fc"/><polygon points="29,14 32,24 29,30 26,24" fill="#7dd3fc"/>'
        },
        i_syn_a: {
          role: 'synA', isSynergy: true, name: '凝毒冰晶', max: 1, reqAll: ['i_a2', 'p_core'],
          desc: '寒冰命中中毒敵人時將其封成「凝毒冰晶」，觸發碎冰斬時向周圍 125px 擴散劇毒。',
          pic: '<polygon points="20,6 31,15 27,32 13,32 9,15" fill="#16a34a" stroke="#7dd3fc" stroke-width="2.2"/><circle cx="18" cy="20" r="3" fill="#bbf7d0"/><circle cx="24" cy="24" r="2.2" fill="#86efac"/>'
        },
        i_b2: {
          role: 'passB', name: '霜凍領域', max: 2, reqAll: ['i_core'],
          desc: '每級擴大寒冰技能作用半徑，施放時賦予自身冰晶護盾。',
          pic: '<polygon points="20,6 32,13 32,27 20,34 8,27 8,13" fill="#0369a1" stroke="#bae6fd" stroke-width="2"/><polygon points="20,12 26,16 26,24 20,28 14,24 14,16" fill="#7dd3fc" opacity="0.65"/>'
        },
        i_syn_b: {
          role: 'synB', isSynergy: true, name: '蒸氣迷霧', max: 1, reqAll: ['i_b2', 'f_core'],
          desc: '寒冰命中燃燒目標時產生 4 秒「蒸氣迷霧」，霧內敵人的紅圈前搖蓄力速度減慢 30%。',
          pic: '<circle cx="15" cy="22" r="8" fill="#cbd5e1" opacity="0.65"/><circle cx="25" cy="20" r="9" fill="#e2e8f0" opacity="0.7"/><circle cx="20" cy="14" r="7" fill="#f8fafc" opacity="0.75"/><circle cx="20" cy="27" r="3" fill="#fb923c"/>'
        },
        i_a3: {
          role: 'ultA', isUlt: true, name: '環身冰刃', max: 1, cd: 6.0, reqAll: [], reqAny: ['i_a2', 'i_b2'], mutex: 'i_b3',
          desc: '終極質變（二選一）：召喚 5 把旋轉冰刃環繞自身自動切割敵人並施加寒意。',
          pic: '<circle cx="20" cy="20" r="12" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4 4"/><polygon points="20,4 23,10 17,10" fill="#e0f2fe"/><polygon points="36,20 30,23 30,17" fill="#e0f2fe"/><polygon points="20,36 23,30 17,30" fill="#e0f2fe"/><polygon points="4,20 10,23 10,17" fill="#e0f2fe"/>'
        },
        i_b3: {
          role: 'ultB', isUlt: true, name: '絕對零度', max: 1, cd: 5.5, reqAll: [], reqAny: ['i_a2', 'i_b2'], mutex: 'i_a3',
          desc: '終極質變（二選一）：大範圍深層凍結周圍所有敵人並引爆高削韌碎冰巨爆。',
          pic: '<circle cx="20" cy="20" r="15" fill="#0c4a6e" stroke="#ffffff" stroke-width="2"/><polygon points="20,8 23,17 32,20 23,23 20,32 17,23 8,20 17,17" fill="#bae6fd"/>'
        }
      }
    },

    lightning: {
      key: 'lightning', name: '雷霆', subtitle: '連鎖彈射・高機動・破防易傷',
      color: '#eab308', bg: '#262009', baseCd: 3.8,
      slotKeys: ['l_core', 'l_syn_core', 'l_a2', 'l_syn_a', 'l_b2', 'l_syn_b', 'l_a3', 'l_b3'],
      nodes: {
        l_core: {
          role: 'core', name: '連鎖閃電', max: 1, cd: 3.8, reqAll: [],
          desc: '釋放高壓電弧在鄰近敵群間連續彈射造成雷系傷害。',
          pic: '<circle cx="20" cy="20" r="15" fill="#3b2f06"/><polygon points="22,5 11,21 19,21 17,35 29,18 21,18" fill="#fde047" stroke="#fff" stroke-width="1"/>'
        },
        l_syn_core: {
          role: 'synCore', isSynergy: true, name: '過載爆破', max: 1, reqAll: ['l_core', 'f_core'],
          desc: '雷霆命中燃燒敵人時消耗燃燒，觸發大範圍高削韌擊退的「超載爆破」（0.95× ATK＋42 削韌）。',
          pic: '<polygon points="20,5 24,14 34,13 27,21 31,31 20,26 9,31 13,21 6,13 16,14" fill="#f43f5e" stroke="#fde047" stroke-width="1.8"/><circle cx="20" cy="20" r="4" fill="#fff"/>'
        },
        l_a2: {
          role: 'passA', name: '高壓電弧', max: 2, reqAll: ['l_core'],
          desc: '每級增加連鎖閃電彈射目標數，並附加短暫麻痺打斷。',
          pic: '<polyline points="6,26 14,14 21,24 28,10 34,20" fill="none" stroke="#fde047" stroke-width="3" stroke-linejoin="round"/><circle cx="14" cy="14" r="3" fill="#fff"/><circle cx="28" cy="10" r="3" fill="#fff"/>'
        },
        l_syn_a: {
          role: 'synA', isSynergy: true, name: '高壓導柱', max: 1, reqAll: ['l_a2', 'e_core'],
          desc: '雷霆擊中大地石柱轉化為自動放電的「避雷晶柱」；雷雲遇火則升格為「電漿風暴」。',
          pic: '<polygon points="13,12 20,8 27,12 27,28 20,32 13,28" fill="#1e3a8a" stroke="#fde047" stroke-width="2"/><ellipse cx="20" cy="20" rx="15" ry="6" fill="none" stroke="#38bdf8" stroke-width="1.6" transform="rotate(-20 20 20)"/><circle cx="20" cy="20" r="4" fill="#fff"/>'
        },
        l_b2: {
          role: 'passB', name: '磁暴加速', max: 2, reqAll: ['l_core'],
          desc: '施放雷霆技能後短暫獲得磁暴加速，大幅提升移動手感。',
          pic: '<path d="M8 14 L22 14 M10 20 L28 20 M8 26 L20 26" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/><polygon points="28,12 35,20 28,28" fill="#facc15"/>'
        },
        l_syn_b: {
          role: 'synB', isSynergy: true, name: '超導破甲', max: 1, reqAll: ['l_b2', 'i_core'],
          desc: '雷霆命中凍結或緩速敵人時觸發「超導破甲」，6 秒內令敵人承傷提高 +22%。',
          pic: '<path d="M11 10 H29 V21 C29 28 20 33 20 33 C20 33 11 28 11 21 Z" fill="#1e3a8a" stroke="#7dd3fc" stroke-width="2"/><path d="M22 9 L16 20 L23 20 L18 32" stroke="#fde047" stroke-width="2.2" fill="none"/>'
        },
        l_a3: {
          role: 'ultA', isUlt: true, name: '雷雲風暴', max: 1, cd: 5.5, reqAll: [], reqAny: ['l_a2', 'l_b2'], mutex: 'l_b3',
          desc: '終極質變（二選一）：召喚移動雷雲持續對下方敵人降下高壓落雷。',
          pic: '<circle cx="15" cy="15" r="7" fill="#581c87"/><circle cx="24" cy="15" r="8" fill="#6b21a8"/><polyline points="19,20 16,27 21,27 18,35" fill="none" stroke="#fde047" stroke-width="2.6"/>'
        },
        l_b3: {
          role: 'ultB', isUlt: true, name: '雷光閃擊', max: 1, cd: 3.8, reqAll: [], reqAny: ['l_a2', 'l_b2'], mutex: 'l_a3',
          desc: '終極質變（二選一）：化作雷光瞬間突進斬穿路徑敵人並附帶短暫無敵。',
          pic: '<path d="M6 30 L32 8" stroke="#fde047" stroke-width="5" stroke-linecap="round"/><path d="M6 30 L32 8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><polygon points="28,6 36,6 34,14" fill="#fde047"/>'
        }
      }
    },

    wind: {
      key: 'wind', name: '疾風', subtitle: '範圍風傷・強化牽引・元素染色',
      color: '#2dd4bf', bg: '#092625', baseCd: 4.5,
      slotKeys: ['w_core', 'w_syn_core', 'w_a2', 'w_syn_a', 'w_b2', 'w_syn_b', 'w_a3', 'w_b3'],
      nodes: {
        w_core: {
          role: 'core', name: '疾風龍捲', max: 1, cd: 4.5, reqAll: [],
          desc: '召喚持續造成風系範圍傷害的疾風龍捲（基礎版無牽引聚怪；需點亮「強風牽引」才啟用聚怪，並需解鎖連攜支線才可染色擴散）。',
          pic: '<circle cx="20" cy="20" r="16" fill="#0d4a46"/><path d="M8 14 Q20 6 32 14" stroke="#99f6e4" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 21 Q20 15 30 21" stroke="#2dd4bf" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M13 28 Q20 24 27 28" stroke="#5eead4" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
        },
        w_syn_core: {
          role: 'synCore', isSynergy: true, name: '熾風染色', max: 1, reqAll: ['w_core', 'f_core'],
          desc: '疾風龍捲接觸烈焰技能或燃燒敵人時染為「烈焰龍捲」，持續對捲入敵人擴散燃燒與額外火傷。',
          pic: '<circle cx="20" cy="20" r="16" fill="#3b1509"/><path d="M8 22 Q20 14 32 22" stroke="#2dd4bf" stroke-width="2.5" fill="none"/><path d="M20 6 C25 12 29 16 29 22 A9 9 0 1 1 11 22 C11 16 15 12 20 6 Z" fill="#f97316"/><path d="M20 13 C23 17 24 20 24 23 A4 4 0 1 1 16 23 C16 20 17 17 20 13 Z" fill="#fde047"/>'
        },
        w_a2: {
          role: 'passA', name: '強風牽引', max: 2, reqAll: ['w_core'],
          desc: '【啟用聚怪】賦予疾風龍捲向內牽引聚怪效果；每級強化拉拽力道、擴大範圍並延長持續時間。',
          pic: '<circle cx="20" cy="20" r="15" fill="#134e4a" stroke="#2dd4bf" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M6 20 L14 20 M11 17 L14 20 L11 23 M34 20 L26 20 M29 17 L26 20 L29 23" stroke="#99f6e4" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="20" cy="20" r="4" fill="#f0fdfa"/>'
        },
        w_syn_a: {
          role: 'synA', isSynergy: true, name: '霜雷氣旋', max: 1, reqAll: ['w_a2'], reqAny: ['i_core', 'l_core'],
          desc: '龍捲接觸寒冰或雷霆時染為「暴風雪域」或「雷暴氣旋」，大範圍擴散減速／麻痺效果。',
          pic: '<circle cx="20" cy="20" r="16" fill="#0c2d48"/><path d="M20 7 L20 33 M9 14 L31 26 M31 14 L9 26" stroke="#7dd3fc" stroke-width="2.2" stroke-linecap="round"/><circle cx="20" cy="20" r="4" fill="#e0f2fe"/><path d="M7 30 Q20 24 33 30" stroke="#2dd4bf" stroke-width="2.2" fill="none"/>'
        },
        w_b2: {
          role: 'passB', name: '擴散增幅', max: 2, reqAll: ['w_core'],
          desc: '每級提升疾風技能傷害，並擴大染色／元素擴散的作用半徑。',
          pic: '<circle cx="20" cy="20" r="14" fill="#0f3d3e"/><path d="M20 6 A14 14 0 0 1 34 20 M20 34 A14 14 0 0 1 6 20" stroke="#5eead4" stroke-width="2.8" fill="none" stroke-linecap="round"/><circle cx="20" cy="20" r="5" fill="#99f6e4"/>'
        },
        w_syn_b: {
          role: 'synB', isSynergy: true, name: '毒風漫捲', max: 1, reqAll: ['w_b2', 'p_core'],
          desc: '龍捲接觸劇毒時染為「毒霧氣旋」全場擴毒；若已解鎖毒氣引燃，遇火可整團引爆清場。',
          pic: '<circle cx="20" cy="20" r="16" fill="#0b2e19"/><circle cx="16" cy="22" r="7" fill="#22c55e" opacity="0.85"/><circle cx="25" cy="18" r="6" fill="#4ade80" opacity="0.85"/><path d="M7 13 Q20 7 33 13" stroke="#5eead4" stroke-width="2.2" fill="none"/>'
        },
        w_a3: {
          role: 'ultA', isUlt: true, name: '真空風暴', max: 1, cd: 5.5, reqAll: [], reqAny: ['w_a2', 'w_b2'], mutex: 'w_b3',
          desc: '終極質變（二選一）：召喚巨型強力聚怪龍捲，結束時觸發高削韌真空爆壓。',
          pic: '<circle cx="20" cy="20" r="17" fill="#092c2e" stroke="#fde047" stroke-width="1.5"/><circle cx="20" cy="20" r="11" fill="none" stroke="#5eead4" stroke-width="2.5" stroke-dasharray="8 4"/><circle cx="20" cy="20" r="5" fill="#fff"/>'
        },
        w_b3: {
          role: 'ultB', isUlt: true, name: '蒼穹風刃', max: 1, cd: 3.8, reqAll: [], reqAny: ['w_a2', 'w_b2'], mutex: 'w_a3',
          desc: '終極質變（二選一）：向前斬出三道貫穿劈砍風刃，強制範圍擴散已解鎖的元素異常。',
          pic: '<circle cx="20" cy="20" r="17" fill="#0c3438"/><path d="M7 10 Q28 16 14 33 Q20 19 7 10 Z" fill="#5eead4"/><path d="M15 7 Q36 14 22 33 Q28 18 15 7 Z" fill="#f0fdfa"/>'
        }
      }
    },

    poison: {
      key: 'poison', name: '劇毒', subtitle: '腐蝕毒沼・持續耗血・高風險爆燃',
      color: '#4ade80', bg: '#0a2614', baseCd: 4.2,
      slotKeys: ['p_core', 'p_syn_core', 'p_a2', 'p_syn_a', 'p_b2', 'p_syn_b', 'p_a3', 'p_b3'],
      nodes: {
        p_core: {
          role: 'core', name: '劇毒沼池', max: 1, cd: 4.2, reqAll: [],
          desc: '朝目標方向投擲毒瓶形成 6 秒腐蝕毒池（場上最多 2 灘）。',
          pic: '<ellipse cx="20" cy="24" rx="15" ry="9" fill="#15803d" stroke="#4ade80" stroke-width="1.8"/><circle cx="14" cy="22" r="3" fill="#bbf7d0"/><circle cx="25" cy="24" r="2.5" fill="#86efac"/><circle cx="20" cy="13" r="3.5" fill="#4ade80"/>'
        },
        p_syn_core: {
          role: 'synCore', isSynergy: true, name: '爆燃催化', max: 1, reqAll: ['p_core', 'f_core'],
          desc: '強化毒池遇火時的爆燃範圍與削韌；若於爆燃瞬間以閃避無敵幀規避自傷，立刻返還 30% 劇毒冷卻。',
          pic: '<circle cx="20" cy="20" r="14" fill="#15803d" stroke="#fde047" stroke-width="2.2"/><circle cx="20" cy="20" r="7" fill="#f97316"/><circle cx="20" cy="20" r="3" fill="#fff"/>'
        },
        p_a2: {
          role: 'passA', name: '濃烈酸液', max: 2, reqAll: ['p_core'],
          desc: '每級提高中毒腐蝕傷害並降低中毒敵人的移動速度。',
          pic: '<path d="M20 7 L28 19 A9 9 0 1 1 12 19 Z" fill="#16a34a" stroke="#86efac" stroke-width="1.6"/><circle cx="17" cy="23" r="2" fill="#ecfccb"/><circle cx="23" cy="20" r="1.5" fill="#ecfccb"/>'
        },
        p_syn_a: {
          role: 'synA', isSynergy: true, name: '神經癱瘓', max: 1, reqAll: ['p_a2', 'l_core'],
          desc: '中毒敵人受到雷霆擊中時中斷紅圈蓄力、短暫麻痺，並立即加速一次劇毒腐蝕跳傷。',
          pic: '<circle cx="20" cy="20" r="14" fill="#14331b" stroke="#c084fc" stroke-width="2"/><polyline points="12,24 18,16 22,22 28,12" fill="none" stroke="#e879f9" stroke-width="2.5"/><circle cx="13" cy="13" r="2.5" fill="#4ade80"/>'
        },
        p_b2: {
          role: 'passB', name: '廣域毒霧', max: 2, reqAll: ['p_core'],
          desc: '每級擴大毒池半徑並延長毒池存在時間。',
          pic: '<circle cx="14" cy="21" r="8" fill="#16a34a" opacity="0.75"/><circle cx="26" cy="21" r="8" fill="#22c55e" opacity="0.75"/><circle cx="20" cy="14" r="8" fill="#4ade80" opacity="0.75"/>'
        },
        p_syn_b: {
          role: 'synB', isSynergy: true, name: '蝕骨毒冰', max: 1, reqAll: ['p_b2', 'i_core'],
          desc: '身處毒池內的凍結敵人承受 +25% 中毒跳傷，且凝毒冰晶碎裂時的擴毒半徑擴大 30%。',
          pic: '<polygon points="20,6 32,20 20,34 8,20" fill="#15803d" stroke="#7dd3fc" stroke-width="2"/><polygon points="20,12 26,20 20,28 14,20" fill="#4ade80"/>'
        },
        p_a3: {
          role: 'ultA', isUlt: true, name: '瘟疫散播', max: 1, cd: 4.8, reqAll: [], reqAny: ['p_a2', 'p_b2'], mutex: 'p_b3',
          desc: '終極質變（二選一）：中毒敵人倒下時自動炸開新毒霧，將劇毒傳染給周圍敵人。',
          pic: '<circle cx="20" cy="20" r="7" fill="#22c55e"/><circle cx="9" cy="11" r="4" fill="#4ade80"/><circle cx="31" cy="11" r="4" fill="#4ade80"/><circle cx="9" cy="29" r="4" fill="#4ade80"/><circle cx="31" cy="29" r="4" fill="#4ade80"/>'
        },
        p_b3: {
          role: 'ultB', isUlt: true, name: '猛毒連彈', max: 1, cd: 4.2, reqAll: [], reqAny: ['p_a2', 'p_b2'], mutex: 'p_a3',
          desc: '終極質變（二選一）：扇形連發 3 顆劇毒彈並於落點生成毒池，快速鋪滿戰場。',
          pic: '<circle cx="12" cy="13" r="5" fill="#4ade80"/><circle cx="26" cy="20" r="6" fill="#22c55e" stroke="#bbf7d0" stroke-width="1.5"/><circle cx="12" cy="28" r="5" fill="#4ade80"/>'
        }
      }
    },

    earth: {
      key: 'earth', name: '大地', subtitle: '實體造物阻隔・震地削韌・柱體轉化',
      color: '#a8a29e', bg: '#221f1c', baseCd: 4.8,
      slotKeys: ['e_core', 'e_syn_core', 'e_a2', 'e_syn_a', 'e_b2', 'e_syn_b', 'e_a3', 'e_b3'],
      nodes: {
        e_core: {
          role: 'core', name: '大地石柱', max: 1, cd: 4.8, reqAll: [],
          desc: '召喚 8 秒實體阻隔石柱，可卡住怪物走位並格擋敵方投射物（場上最多 2 根）。',
          pic: '<polygon points="12,11 20,7 28,11 28,29 20,33 12,29" fill="#57534e" stroke="#d6d3d1" stroke-width="2"/><path d="M16 13 L20 20 L24 16 M20 20 L18 28" fill="none" stroke="#1c1917" stroke-width="1.8"/>'
        },
        e_syn_core: {
          role: 'synCore', isSynergy: true, name: '碎柱飛石', max: 1, reqAll: ['e_core'],
          desc: '使用劈砍、重擊或震地主動打碎石柱，引發「碎柱濺射」（1.25× ATK 範圍飛石＋3 秒緩速＋25 削韌）。',
          pic: '<polygon points="10,12 18,10 16,19 9,17" fill="#a8a29e"/><polygon points="24,9 32,14 27,20 22,15" fill="#d6d3d1"/><polygon points="12,24 20,23 18,32 10,30" fill="#78716c"/><polygon points="23,24 31,26 28,33 22,30" fill="#a8a29e"/><circle cx="20" cy="20" r="3" fill="#fde047"/>'
        },
        e_a2: {
          role: 'passA', name: '厚重岩壁', max: 2, reqAll: ['e_core'],
          desc: '每級延長石柱持續時間並強化碎柱飛石的傷害與緩速效果。',
          pic: '<rect x="7" y="12" width="26" height="18" rx="3" fill="#57534e" stroke="#d6d3d1" stroke-width="2"/><line x1="7" y1="21" x2="33" y2="21" stroke="#292524" stroke-width="1.8"/><line x1="20" y1="12" x2="20" y2="21" stroke="#292524" stroke-width="1.8"/>'
        },
        e_syn_a: {
          role: 'synA', isSynergy: true, name: '元素共鳴柱', max: 1, reqAll: ['e_a2'], reqAny: ['f_core', 'l_core'],
          desc: '提升熔岩噴柱與避雷晶柱的自動攻擊頻率 25% 並延長存在時間 +2 秒。',
          pic: '<polygon points="13,11 20,7 27,11 27,29 20,33 13,29" fill="#44403c" stroke="#e0a44b" stroke-width="2"/><path d="M13 18 L20 14 L20 26 L13 22 Z" fill="#f97316"/><path d="M27 18 L20 14 L20 26 L27 22 Z" fill="#38bdf8"/>'
        },
        e_b2: {
          role: 'passB', name: '震地衝擊', max: 2, reqAll: ['e_core'],
          desc: '召喚石柱瞬間引發周圍震地重擊，大幅提升架勢條削韌。',
          pic: '<ellipse cx="20" cy="26" rx="15" ry="7" fill="none" stroke="#d6d3d1" stroke-width="2.2"/><ellipse cx="20" cy="26" rx="8" ry="3.5" fill="#a8a29e"/><path d="M20 8 L20 22 M15 17 L20 22 L25 17" stroke="#fde047" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
        },
        e_syn_b: {
          role: 'synB', isSynergy: true, name: '裂地聚能', max: 1, reqAll: ['e_b2'], reqAny: ['w_core', 'p_core'],
          desc: '在龍捲風或毒池附近（280px）升起石柱時，以地脈震波將外圍敵人彈入中心並造成 0.85× 聚能震傷；連攜毒池時額外觸發「裂地毒湧」，強制範圍中毒並延長毒池 2 秒。',
          pic: '<circle cx="20" cy="20" r="14" fill="none" stroke="#a8a29e" stroke-width="2" stroke-dasharray="5 3"/><path d="M8 20 L15 20 M32 20 L25 20 M20 8 L20 15 M20 32 L20 25" stroke="#5eead4" stroke-width="2.2" stroke-linecap="round"/><circle cx="20" cy="20" r="4" fill="#d6d3d1"/>'
        },
        e_a3: {
          role: 'ultA', isUlt: true, name: '巨岩崩裂', max: 1, cd: 5.4, reqAll: [], reqAny: ['e_a2', 'e_b2'], mutex: 'e_b3',
          desc: '終極質變（二選一）：重砸大地引發大範圍震地衝擊並升起更粗壯的巨型石柱。',
          pic: '<polygon points="8,28 14,10 22,7 31,14 33,28" fill="#78716c" stroke="#fde047" stroke-width="2"/><polyline points="18,10 21,19 16,27" fill="none" stroke="#fde047" stroke-width="2"/>'
        },
        e_b3: {
          role: 'ultB', isUlt: true, name: '雙生晶柱', max: 1, cd: 5.2, reqAll: [], reqAny: ['e_a2', 'e_b2'], mutex: 'e_a3',
          desc: '終極質變（二選一）：左右對稱一次召喚 2 根石柱封鎖敵人動線，極利於火／雷雙柱共鳴。',
          pic: '<polygon points="8,14 13,10 18,14 18,28 13,31 8,28" fill="#57534e" stroke="#fb923c" stroke-width="1.8"/><polygon points="22,14 27,10 32,14 32,28 27,31 22,28" fill="#57534e" stroke="#fde047" stroke-width="1.8"/>'
        }
      }
    }
  };

  // 建立全域節點索引表（方便跨系前置查詢與顯示中文名稱）
  const NODE_INDEX = {};
  Object.keys(RPG.data.SKILL_TREES).forEach(elemKey => {
    const tr = RPG.data.SKILL_TREES[elemKey];
    Object.keys(tr.nodes).forEach(nid => {
      NODE_INDEX[nid] = { elemKey, elemName: tr.name, node: tr.nodes[nid] };
    });
  });

  RPG.skills.getNodeInfo = function (nid) {
    return NODE_INDEX[nid] || null;
  };

  RPG.skills.getAllNodeIds = function () {
    return Object.keys(NODE_INDEX);
  };

  // 檢查單一節點的前置與互斥條件（UI 灰暗停用、Hover 提示與點數升級共用唯一真相）
  RPG.skills.checkNodeReqs = function (nid, player) {
    const p = player || RPG.state.player;
    const info = NODE_INDEX[nid];
    if (!info) return { ok: false, isMutexBlocked: false, items: [] };
    const nd = info.node;
    const items = [];
    let allMet = true;

    const isMutexBlocked = !!(nd.mutex && (p.nodes[nd.mutex] || 0) > 0);
    if (isMutexBlocked) {
      const mInfo = NODE_INDEX[nd.mutex];
      items.push({ met: false, isMutex: true, label: '已選定互斥終極技【' + (mInfo ? mInfo.node.name : nd.mutex) + '】' });
      allMet = false;
    }

    (nd.reqAll || []).forEach(reqId => {
      const rInfo = NODE_INDEX[reqId];
      const met = (p.nodes[reqId] || 0) > 0;
      if (!met) allMet = false;
      const prefix = rInfo && rInfo.elemKey !== info.elemKey ? ('【' + rInfo.elemName + '系】') : '';
      items.push({ met, reqId, elemKey: rInfo ? rInfo.elemKey : null, label: prefix + (rInfo ? rInfo.node.name : reqId) + ' Lv.1' });
    });

    if (nd.reqAny && nd.reqAny.length > 0) {
      const anyMet = nd.reqAny.some(reqId => (p.nodes[reqId] || 0) > 0);
      if (!anyMet) allMet = false;
      const names = nd.reqAny.map(reqId => {
        const rInfo = NODE_INDEX[reqId];
        const prefix = rInfo && rInfo.elemKey !== info.elemKey ? ('【' + rInfo.elemName + '系】') : '';
        return prefix + (rInfo ? rInfo.node.name : reqId) + ' Lv.1';
      }).join(' 或 ');
      items.push({ met: anyMet, reqIds: nd.reqAny, label: names });
    }

    return { ok: allMet, isMutexBlocked, items };
  };

  // 檢查某節點退點 1 級後是否會破壞其他已投資節點的前置依賴
  RPG.skills.canDowngradeNode = function (nid, player) {
    const p = player || RPG.state.player;
    const cur = p.nodes[nid] || 0;
    if (cur <= 0) return { ok: false, reason: '尚未投資此技能' };
    if (cur > 1) return { ok: true }; // 退點後仍 >= 1，不影響任何依賴
    // 模擬退成 0 檢查所有其他已點節點
    const simNodes = Object.assign({}, p.nodes, { [nid]: 0 });
    const simPlayer = { nodes: simNodes };
    const allIds = Object.keys(NODE_INDEX);
    for (let i = 0; i < allIds.length; i++) {
      const oid = allIds[i];
      if (oid === nid || !(simNodes[oid] > 0)) continue;
      const chk = RPG.skills.checkNodeReqs(oid, simPlayer);
      if (!chk.ok) {
        const oInfo = NODE_INDEX[oid];
        return { ok: false, reason: '【' + oInfo.elemName + '・' + oInfo.node.name + '】正依賴此技能作為前置' };
      }
    }
    return { ok: true };
  };

  RPG.skills.getSkillSvg = function (sk) {
    return SKILL_SVGS[sk] || '<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  };

  RPG.skills.getSkillColor = function (sk) {
    return SKILL_COLORS[sk] || '#827b70';
  };

  RPG.skills.getNodePictorialSvg = function (nid) {
    const info = NODE_INDEX[nid];
    if (!info) return '<svg viewBox="0 0 40 40" class="node-pic-svg">' + WHIRLWIND_PICTORIAL + '</svg>';
    return '<svg viewBox="0 0 40 40" class="node-pic-svg">' + info.node.pic + '</svg>';
  };

  RPG.skills.getActiveSkillPictorialSvg = function (sk, player) {
    const p = player || RPG.state.player;
    if (sk === 'whirlwind') return '<svg viewBox="0 0 40 40" class="node-pic-svg">' + WHIRLWIND_PICTORIAL + '</svg>';
    const tr = RPG.data.SKILL_TREES[sk];
    if (!tr) return '';
    const ks = tr.slotKeys;
    const ultA = ks[6], ultB = ks[7], core = ks[0];
    if ((p.nodes[ultA] || 0) > 0) return RPG.skills.getNodePictorialSvg(ultA);
    if ((p.nodes[ultB] || 0) > 0) return RPG.skills.getNodePictorialSvg(ultB);
    return RPG.skills.getNodePictorialSvg(core);
  };

  RPG.skills.getTreePoints = function (elem, player) {
    const p = player || RPG.state.player;
    const tree = RPG.data.SKILL_TREES[elem];
    if (!tree) return { spent: 0, max: 9 };
    let spent = 0;
    Object.keys(tree.nodes).forEach(k => { spent += (p.nodes[k] || 0); });
    // 1(core) + 2(a2) + 2(b2) + 3(synergies) + 1(mutex ult) = 9 SP max per tree
    return { spent, max: 9 };
  };

  RPG.skills.getTotalSpentSp = function (player) {
    const p = player || RPG.state.player;
    let total = 0;
    Object.keys(NODE_INDEX).forEach(k => { total += (p.nodes[k] || 0); });
    return total;
  };

  RPG.skills.getSkillMeta = function (sk) {
    const svg = RPG.skills.getSkillSvg(sk);
    const color = RPG.skills.getSkillColor(sk);
    if (sk === 'whirlwind') return { ico: '🌀', svg, color, name: '旋風斬', cd: 3.0 };
    const n = RPG.state.player.nodes;
    if (sk === 'flame') {
      if (n.f_a3 > 0) return { ico: '☄️', svg, color, name: '隕石天降', cd: 4.5 };
      if (n.f_b3 > 0) return { ico: '🌋', svg, color, name: '熔岩炎環', cd: 4.2 };
      return { ico: '🔥', svg, color, name: '烈焰火球', cd: 3.5 };
    }
    if (sk === 'frost') {
      if (n.i_a3 > 0) return { ico: '💠', svg, color, name: '環身冰刃', cd: 6.0 };
      if (n.i_b3 > 0) return { ico: '🧊', svg, color, name: '絕對零度', cd: 5.5 };
      return { ico: '❄️', svg, color, name: '冰霜新星', cd: 4.0 };
    }
    if (sk === 'lightning') {
      if (n.l_a3 > 0) return { ico: '🌩️', svg, color, name: '雷雲風暴', cd: 5.5 };
      if (n.l_b3 > 0) return { ico: '⚡', svg, color, name: '雷光閃擊', cd: 3.8 };
      return { ico: '⚡', svg, color, name: '連鎖閃電', cd: 3.8 };
    }
    if (sk === 'wind') {
      if (n.w_a3 > 0) return { ico: '🌀', svg, color, name: '真空風暴', cd: 5.5 };
      if (n.w_b3 > 0) return { ico: '🌬️', svg, color, name: '蒼穹風刃', cd: 3.8 };
      return { ico: '🌪️', svg, color, name: '疾風龍捲', cd: 4.5 };
    }
    if (sk === 'poison') {
      if (n.p_a3 > 0) return { ico: '☠️', svg, color, name: '瘟疫散播', cd: 4.8 };
      if (n.p_b3 > 0) return { ico: '🧪', svg, color, name: '猛毒連彈', cd: 4.2 };
      return { ico: '☠️', svg, color, name: '劇毒沼池', cd: 4.2 };
    }
    if (sk === 'earth') {
      if (n.e_a3 > 0) return { ico: '⛰️', svg, color, name: '巨岩崩裂', cd: 5.4 };
      if (n.e_b3 > 0) return { ico: '🪨', svg, color, name: '雙生晶柱', cd: 5.2 };
      return { ico: '🪨', svg, color, name: '大地石柱', cd: 4.8 };
    }
    return null;
  };
})(window.RPG = window.RPG || {});
