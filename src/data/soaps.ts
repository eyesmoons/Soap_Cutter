import type { SoapId, SoapItem } from '../types/soap';

export const SOAP_CATALOG: SoapItem[] = [
  {
    id: 'sea-salt-mint',
    name: '海盐薄荷',
    scentNote: '微凉脆感 · 粗粒海盐',
    stampText: '清风',
    textureLabel: '高脆度',
    baseColor: '#C9DFD6',
    topHighlight: '#E3F0EA',
    sideColor: '#A2C2B6',
    deepSideColor: '#81A396',
    swirlColor: '#EEF7F3',
    fleckColor: '#FFFFFF',
    shavingColor: '#DCECE5',
    crispness: 1.22,
    quotes: [
      '把杂念一片片削下来，脑海里留一点海风就够了。',
      '不必事事立刻有答案，先让呼吸慢半拍。',
      '刚才那几十秒的清脆声响，只属于你一个人。',
    ],
  },
  {
    id: 'white-peach',
    name: '白桃乌龙',
    scentNote: '清甜柔滑 · 乌龙茶末',
    stampText: '微甜',
    textureLabel: '柔脆感',
    baseColor: '#F0CFC4',
    topHighlight: '#F9E5DE',
    sideColor: '#D6AEA0',
    deepSideColor: '#B5897B',
    swirlColor: '#FCF0EC',
    fleckColor: '#9B755E',
    shavingColor: '#F7DFD7',
    crispness: 1.04,
    quotes: [
      '今天已经很认真了，剩下的事交给明天的阳光。',
      '像削掉一层薄薄的糖霜，紧绷的肩膀也松一点吧。',
      '生活偶尔粘手，切开之后其实很清甜。',
    ],
  },
  {
    id: 'oat-honey',
    name: '燕麦蜂蜜',
    scentNote: '温润谷物 · 细密沙砾',
    stampText: '温润',
    textureLabel: '沙砾感',
    baseColor: '#E8D5B3',
    topHighlight: '#F5E8CE',
    sideColor: '#CCB38A',
    deepSideColor: '#AC926A',
    swirlColor: '#FAF2E1',
    fleckColor: '#A37C4E',
    shavingColor: '#F2E4C8',
    crispness: 0.9,
    quotes: [
      '慢一点也没关系，温热踏实的节奏最养人。',
      '把今天的小疲惫折好收进手账，今晚早点休息。',
      '一点点重复的小动作，也能把心抚平。',
    ],
  },
  {
    id: 'lavender-cream',
    name: '薰衣草奶霜',
    scentNote: '静谧草本 · 干花碎瓣',
    stampText: '安神',
    textureLabel: '细腻脆',
    baseColor: '#D6CEE2',
    topHighlight: '#EAE4F2',
    sideColor: '#B6ABC7',
    deepSideColor: '#9488A8',
    swirlColor: '#F3EFF8',
    fleckColor: '#776791',
    shavingColor: '#E5DFEE',
    crispness: 1.08,
    quotes: [
      '夜晚不需要追赶进度，只需要安静地待一会儿。',
      '所有喧闹都先按个静音，听听指尖沙沙的节奏。',
      '允许自己什么都不想，发呆也是正经休息。',
    ],
  },
  {
    id: 'matcha-latte',
    name: '抹茶拿铁',
    scentNote: '微苦回甘 · 奶纹交错',
    stampText: '沉静',
    textureLabel: '清脆感',
    baseColor: '#C5D3B6',
    topHighlight: '#DFE8D4',
    sideColor: '#A2B490',
    deepSideColor: '#819370',
    swirlColor: '#EFF4E7',
    fleckColor: '#667A53',
    shavingColor: '#D9E4CC',
    crispness: 1.14,
    quotes: [
      '心浮气躁的时候，手头的一件小事就能把人拉回当下。',
      '清苦之后有回甘，切完这块皂就继续轻装出发。',
      '把注意力还给指尖，世界忽然安静了下来。',
    ],
  },
  {
    id: 'osmanthus-amber',
    name: '黑糖桂花',
    scentNote: '焦糖暖香 · 金桂碎蕊',
    stampText: '秋意',
    textureLabel: '酥脆感',
    baseColor: '#DFBC9A',
    topHighlight: '#F0D7BE',
    sideColor: '#C19A76',
    deepSideColor: '#9E7855',
    swirlColor: '#F7E7D6',
    fleckColor: '#B97B23',
    shavingColor: '#ECD1B5',
    crispness: 1.18,
    quotes: [
      '秋风和桂花都不会爽约，好心情也会慢慢回来。',
      '把烦躁切成整整齐齐的小方块，一件件轻放下来。',
      '哪怕只有一分钟的放空，也是送给自己的礼物。',
    ],
  },
];

export const UNIVERSAL_QUOTES: string[] = [
  '把杂念一片片削下来，此刻只听见清脆的沙沙声。',
  '不用每时每刻都保持紧绷，松一口气再往前走。',
  '指尖清脆的几十秒，替大脑按下了一次温柔重启。',
  '允许自己短暂放空，慢慢来反而比较快。',
  '把零碎的烦躁切掉，留下一块干干净净的好心情。',
  '今天的份量已经足够，剩下的交给微风和明天。',
];

export function getSoapById(id: SoapId | string): SoapItem {
  return SOAP_CATALOG.find((s) => s.id === id) ?? SOAP_CATALOG[0];
}

export function pickQuoteForSoap(soap: SoapItem, exclude?: string): string {
  const pool = [...soap.quotes, ...UNIVERSAL_QUOTES].filter((q) => q !== exclude);
  return pool[Math.floor(Math.random() * pool.length)] ?? soap.quotes[0];
}
