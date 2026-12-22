// --- BEANTAG FAMOUS BARISTA RECIPES & LEGENDARY TECHNIQUES ---

/**
 * Helper to calculate calibrated settings for all 10 supported grinders based on target microns (D50).
 *
 * @param {number} microns - Target median particle diameter in micrometers (D50)
 * @param {boolean} isEspresso - Flag for espresso brewing method
 * @param {boolean} isPulsar - Flag for NextLevel Pulsar no-bypass brewer
 * @returns {Object} Complete calibrated settings for all 10 grinders:
 *   - jmax: { rot, num, click, text }
 *   - femobook: { clicks, text }
 *   - k_ultra: { dial, clicks, text }
 *   - ode_gen2: { dial, text }
 *   - df54: { dial, step, text }
 *   - comandante: { clicks, text }
 *   - kingrinder: { clicks, text }
 *   - timemore: { clicks, text }
 *   - timemore_c3: { clicks, text }
 *   - baratza: { step, text }
 */
export function get8GrinderSettingsForMicrons(microns, isEspresso = false, isPulsar = false) {
  let safeM = Math.max(180, Math.min(1300, Number(microns) || 720));
  if (isPulsar && safeM < 740) {
    safeM = 760; // Safeguard against clogging no-bypass filter
  }

  // 1. 1Zpresso J-Max (8.8 µm/click, 90 clicks/rot, 10 clicks/num)
  let jmaxClicks;
  if (safeM <= 320) {
    jmaxClicks = Math.round(90 + ((safeM - 180) / 140) * 45);
  } else if (safeM <= 620) {
    jmaxClicks = Math.round(135 + ((safeM - 320) / 300) * 50);
  } else if (safeM <= 780) {
    jmaxClicks = Math.round(185 + ((safeM - 620) / 160) * 37);
  } else {
    jmaxClicks = Math.round(222 + ((safeM - 780) / 370) * 63);
  }
  const clampedJmax = Math.max(70, Math.min(330, jmaxClicks));
  const jmaxRot = Math.floor(clampedJmax / 90);
  const jmaxRem = clampedJmax % 90;
  const jmaxNum = Math.floor(jmaxRem / 10);
  const jmaxClick = jmaxRem % 10;
  const jmax = {
    rot: jmaxRot,
    num: jmaxNum,
    click: jmaxClick,
    text: `${jmaxRot}.${jmaxNum}.${jmaxClick} (~${safeM} µm)`
  };

  // 2. Femobook A2 (18 µm/click, 40 clicks/rot)
  let femoClicks;
  if (safeM <= 320) {
    femoClicks = Math.round(8 + ((safeM - 180) / 140) * 6);
  } else if (safeM <= 620) {
    femoClicks = Math.round(14 + ((safeM - 320) / 300) * 36);
  } else if (safeM <= 780) {
    femoClicks = Math.round(50 + ((safeM - 620) / 160) * 18);
  } else {
    femoClicks = Math.round(68 + ((safeM - 780) / 370) * 28);
  }
  const clampedFemo = Math.max(6, Math.min(120, femoClicks));
  const femoRot = (clampedFemo / 40).toFixed(1);
  const femobook = {
    clicks: clampedFemo,
    text: `${clampedFemo} clics (~${femoRot} Rot.)`
  };

  // 3. 1Zpresso K-Ultra (20 µm/click, dial 2.0 to 13.0)
  let kDial;
  if (safeM <= 320) {
    kDial = 2.5 + ((safeM - 180) / 140) * 1.7;
  } else if (safeM <= 620) {
    kDial = 4.2 + ((safeM - 320) / 300) * 2.0;
  } else if (safeM <= 780) {
    kDial = 6.2 + ((safeM - 620) / 160) * 2.0;
  } else {
    kDial = 8.2 + ((safeM - 780) / 370) * 3.0;
  }
  const clampedKDial = Math.max(2.0, Math.min(13.0, kDial));
  const roundedKDial = Math.round(clampedKDial * 10) / 10;
  const kUltraClicks = Math.round(roundedKDial * 10);
  const k_ultra = {
    dial: roundedKDial,
    clicks: kUltraClicks,
    text: `${roundedKDial.toFixed(1)} (${kUltraClicks} clics)`
  };

  // 4. Fellow Ode Gen 2 (64mm Flat Burrs, 1.0 to 11.0, filter only)
  let ode_gen2;
  if (isEspresso || safeM < 450) {
    ode_gen2 = {
      dial: 'No apto para espresso',
      text: 'No apto para espresso'
    };
  } else {
    let odeVal;
    if (safeM <= 620) {
      odeVal = 1.1 + ((safeM - 450) / 170) * 1.5;
    } else if (safeM <= 780) {
      odeVal = 2.6 + ((safeM - 620) / 160) * 2.0;
    } else {
      odeVal = 4.6 + ((safeM - 780) / 370) * 4.0;
    }
    const clampedOde = Math.max(1.0, Math.min(11.0, odeVal));
    const intPart = Math.floor(clampedOde);
    const frac = clampedOde - intPart;
    const sub = frac < 0.33 ? 0 : (frac < 0.66 ? 1 : 2);
    const dialStr = `${intPart}.${sub}`;
    ode_gen2 = {
      dial: dialStr,
      text: `Ajuste ${dialStr} (Muelas Planas 64mm)`
    };
  }

  // 4b. DF54 (54mm Flat Burrs, continuous dial 5 - 90, espresso & filter)
  let df54Dial;
  if (safeM <= 320) {
    df54Dial = Math.round(10 + ((safeM - 180) / 140) * 10);
  } else if (safeM <= 620) {
    df54Dial = Math.round(20 + ((safeM - 320) / 300) * 25);
  } else if (safeM <= 780) {
    df54Dial = Math.round(45 + ((safeM - 620) / 160) * 17);
  } else {
    df54Dial = Math.round(62 + ((safeM - 780) / 370) * 23);
  }
  const clampedDf54 = Math.max(5, Math.min(90, df54Dial));
  const df54 = {
    dial: clampedDf54,
    step: clampedDf54,
    text: `Dial ${clampedDf54}`
  };

  // 5. Comandante C40 MK3/MK4 (30 µm/click)
  let comClicks;
  if (safeM <= 320) {
    comClicks = Math.round(8 + ((safeM - 180) / 140) * 5);
  } else if (safeM <= 620) {
    comClicks = Math.round(13 + ((safeM - 320) / 300) * 4);
  } else if (safeM <= 780) {
    comClicks = Math.round(17 + ((safeM - 620) / 160) * 8);
  } else {
    comClicks = Math.round(25 + ((safeM - 780) / 370) * 8);
  }
  const clampedCom = Math.max(6, Math.min(45, comClicks));
  const comandante = {
    clicks: clampedCom,
    text: `${clampedCom} clics`
  };

  // 6. Kingrinder K6 (16 µm/click, 60 clicks/rot)
  let kingClicks;
  if (safeM <= 320) {
    kingClicks = Math.round(18 + ((safeM - 180) / 140) * 20);
  } else if (safeM <= 620) {
    kingClicks = Math.round(38 + ((safeM - 320) / 300) * 36);
  } else if (safeM <= 780) {
    kingClicks = Math.round(74 + ((safeM - 620) / 160) * 28);
  } else {
    kingClicks = Math.round(102 + ((safeM - 780) / 370) * 40);
  }
  const clampedKing = Math.max(12, Math.min(180, kingClicks));
  const kingRot = Math.floor(clampedKing / 60);
  const kingRem = clampedKing % 60;
  const kingrinder = {
    clicks: clampedKing,
    text: `${clampedKing} clics (${kingRot} Rot. ${kingRem} Clics)`
  };

  // 7. Timemore C2 (38mm 5-Core Burrs)
  let timeClicks;
  if (safeM <= 320) {
    timeClicks = Math.round(7 + ((safeM - 180) / 140) * 2);
  } else if (safeM <= 620) {
    timeClicks = Math.round(9 + ((safeM - 320) / 300) * 5);
  } else if (safeM <= 780) {
    timeClicks = Math.round(14 + ((safeM - 620) / 160) * 5);
  } else {
    timeClicks = Math.round(19 + ((safeM - 780) / 370) * 7);
  }
  const clampedTime = Math.max(6, Math.min(34, timeClicks));
  const timemore = {
    clicks: clampedTime,
    text: `${clampedTime} clics`
  };

  // 7b. Timemore C3 (38mm S2C 660 Burrs)
  let c3Clicks;
  if (safeM <= 320) {
    c3Clicks = Math.round(7 + ((safeM - 180) / 140) * 2);
  } else if (safeM <= 620) {
    c3Clicks = Math.round(9 + ((safeM - 320) / 300) * 4);
  } else if (safeM <= 780) {
    c3Clicks = Math.round(13 + ((safeM - 620) / 160) * 4);
  } else {
    c3Clicks = Math.round(17 + ((safeM - 780) / 370) * 7);
  }
  const clampedC3 = Math.max(6, Math.min(30, c3Clicks));
  const timemore_c3 = {
    clicks: clampedC3,
    text: `${clampedC3} clics`
  };

  // 8. Baratza Encore / Encore ESP
  let baratzaStep;
  let baratzaText;
  if (isEspresso || safeM <= 320) {
    baratzaStep = Math.max(6, Math.min(16, Math.round(8 + ((safeM - 180) / 140) * 6)));
    baratzaText = `ESP Ajuste ${baratzaStep} (Pasos micro 8-14)`;
  } else {
    let classicStep;
    if (safeM <= 620) {
      classicStep = Math.round(10 + ((safeM - 320) / 300) * 4);
    } else if (safeM <= 780) {
      classicStep = Math.round(14 + ((safeM - 620) / 160) * 4);
    } else {
      classicStep = Math.round(18 + ((safeM - 780) / 370) * 10);
    }
    baratzaStep = Math.max(8, Math.min(40, classicStep));
    const espFilterStep = Math.min(40, baratzaStep + 10);
    baratzaText = `Ajuste ${baratzaStep} (ESP: ${espFilterStep})`;
  }
  const baratza = {
    step: baratzaStep,
    text: baratzaText
  };

  return {
    jmax,
    femobook,
    k_ultra,
    ode_gen2,
    df54,
    comandante,
    kingrinder,
    timemore,
    timemore_c3,
    baratza
  };
}

export const FAMOUS_RECIPES = [
  {
    id: 'tetsu-4-6',
    name: 'Tetsu Kasuya 4:6',
    author: 'Tetsu Kasuya (Campeón Mundial WBrC 2016)',
    method: 'V60 (Filtrado)',
    description: 'El 40% del agua ajusta el balance acidez/dulzor y el 60% la intensidad.',
    ratio: '1:15',
    ratioVal: 15,
    defaultDose: 20,
    temperature: 92,
    brewTime: '3:30 min',
    grind: 'Gruesa (Tetsu 4:6)',
    grindMicrons: 950,
    grinderSettings: {
      ...get8GrinderSettingsForMicrons(950),
      jmax: { rot: 2, num: 7, click: 0, text: '2.7.0 (~950 µm)' },
      femobook: { clicks: 81, text: '81 clics (~2.0 Rot.)' },
      comandante: { clicks: 29, text: '29 clics' }
    },
    calculatePours: (dose) => {
      const totalWater = Math.round(dose * 15);
      const singlePour = Math.round(totalWater / 5);
      return [
        { step: 1, label: '1º Vertido (Acidez/Dulzura)', water_g: singlePour, total_water_g: singlePour, time: '0:00 - 0:45', description: 'Vertido en espiral desde el centro. Esperar drenaje completo.' },
        { step: 2, label: '2º Vertido (Cuerpo)', water_g: singlePour, total_water_g: singlePour * 2, time: '0:45 - 1:30', description: 'Segundo 20% para fijar el dulzor de base.' },
        { step: 3, label: '3º Vertido (Intensidad 1)', water_g: singlePour, total_water_g: singlePour * 3, time: '1:30 - 2:15', description: 'Primer tercio del 60% de fuerza.' },
        { step: 4, label: '4º Vertido (Intensidad 2)', water_g: singlePour, total_water_g: singlePour * 4, time: '2:15 - 3:00', description: 'Segundo pulso de fuerza.' },
        { step: 5, label: '5º Vertido Final', water_g: totalWater - (singlePour * 4), total_water_g: totalWater, time: '3:00 - 3:30', description: 'Último vertido y dejar drenar por completo.' }
      ];
    },
    steps: [
      'Moler 20g de café en granulometría gruesa (evita sobre-extracción).',
      'Verter 5 pulsos exactos de agua cada 45 segundos permitiendo drenaje.',
      'Los 2 primeros vertidos (40%) definen sabor; los 3 últimos (60%) la fuerza.',
      'Servir y disfrutar una taza limpia, dulce y con acidez balanceada.'
    ],
    notes: 'Taza con claridad cristalina, acidez brillante y dulzura residual sedosa.'
  },
  {
    id: 'turbo-shot',
    name: 'Turbo Shot Espresso (6 Bar)',
    author: 'Prof. Christopher Hendon & Lance Hedrick',
    method: 'Espresso',
    description: 'Extracción rápida a baja presión (6 bar) con molienda gruesa para mayor rendimiento y cero astringencia.',
    ratio: '1:3',
    ratioVal: 3,
    defaultDose: 18,
    temperature: 93,
    brewTime: '15s - 18s',
    grind: 'Espresso Grueso (Turbo Shot)',
    grindMicrons: 360,
    grinderSettings: {
      ...get8GrinderSettingsForMicrons(360, true),
      jmax: { rot: 1, num: 4, click: 5, text: '1.4.5 (~360 µm)' },
      femobook: { clicks: 19, text: '19 clics (~360 µm)' },
      comandante: { clicks: 12, text: '12 clics' }
    },
    calculatePours: (dose) => {
      const output = Math.round(dose * 3);
      return [
        { step: 1, label: 'Pre-infusión Rápida', water_g: 5, total_water_g: 5, time: '0s - 3s', description: 'Saturación rápida a 2-3 bar.' },
        { step: 2, label: 'Extracción Turbo 6 Bar', water_g: output - 5, total_water_g: output, time: '3s - 16s', description: `Flujo continuo y rápido hasta alcanzar ${output}g en taza.` }
      ];
    },
    steps: [
      'Moler sensiblemente más grueso que un espresso tradicional 9 bar.',
      'Presión fijada a 6 bar (o perfil de flujo abierto en máquinas manuales).',
      'Ratio 1:3 (18g entrada -> 54g salida en 15 a 18 segundos).',
      'Mayor porcentaje de extracción (EY > 22%) sin compuestos amargos.'
    ],
    notes: 'Taza jugosa, ultra-frutal, vibrante y con dulzura pronunciada.'
  },
  {
    id: 'aeropress-champion',
    name: 'AeroPress Campeón Mundial',
    author: 'Wendelien van Bunnik (World AeroPress Champion)',
    method: 'AeroPress',
    description: 'Método invertido con dosis alta (concentrado) y dilución bypass en taza.',
    ratio: '1:8.6 + Bypass',
    ratioVal: 8.6,
    defaultDose: 30,
    temperature: 85,
    brewTime: '1:30 min',
    grind: 'Gruesa (AeroPress Inverted)',
    grindMicrons: 900,
    grinderSettings: {
      ...get8GrinderSettingsForMicrons(900),
      jmax: { rot: 2, num: 6, click: 0, text: '2.6.0 (~900 µm)' },
      femobook: { clicks: 77, text: '77 clics (~1.9 Rot.)' },
      comandante: { clicks: 28, text: '28 clics' }
    },
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 30;
      const scale = safeDose / 30;
      const concWater = Math.max(30, Math.round(100 * scale));
      const bypassWater = Math.max(30, Math.round(120 * scale));
      const total = concWater + bypassWater;
      return [
        { step: 1, phase_type: 'pour', label: 'Infusión Invertida (Concentrado)', water_g: concWater, total_water_g: concWater, time: '0:00 - 0:30', description: `Verter ${concWater}g de agua a 85°C sobre ${safeDose}g de café y remover 20 veces.` },
        { step: 2, phase_type: 'press', label: 'Prensado Suave', water_g: 0, total_water_g: concWater, time: '0:30 - 1:00', description: 'Colocar tapa con filtro enjuagado, voltear y prensar suavemente durante 30s.' },
        { step: 3, phase_type: 'pour', label: `Bypass en Taza (+${bypassWater}g Agua)`, water_g: bypassWater, total_water_g: total, time: '1:00 - 1:30', description: `Añadir ${bypassWater}g de agua caliente directamente a la taza para diluir el concentrado.` }
      ];
    },
    steps: [
      'AeroPress en posición invertida con 30g de café molido grueso.',
      'Verter 100g de agua a 85°C y agitar vigorosamente durante 10 segundos.',
      'Voltear a los 30 segundos y prensar hasta escuchar el silbido de aire.',
      'Añadir 100g - 120g de agua caliente a la taza para el balance perfecto.'
    ],
    notes: 'Cuerpo sedoso, explosión aromática dulce y acidez aterciopelada.'
  },
  {
    id: 'aeropress-go-travel',
    name: 'AeroPress Go Travel Compact',
    author: 'Alan Adler & Especialidad Barista',
    method: 'AeroPress Go',
    description: 'Receta optimizada para la cámara compacta (máx 220ml) de la AeroPress Go. Taza sedosa, dulce y sin amargor.',
    ratio: '1:14.3',
    ratioVal: 14.3,
    defaultDose: 14,
    temperature: 90,
    brewTime: '1:45 min',
    grind: 'Medio-Fina (AeroPress Go)',
    grindMicrons: 560,
    grinderSettings: {
      ...get8GrinderSettingsForMicrons(560),
      jmax: { rot: 1, num: 8, click: 5, text: '1.8.5 (~560 µm)' },
      femobook: { clicks: 43, text: '43 clics (~1.1 Rot.)' },
      comandante: { clicks: 16, text: '16 clics' }
    },
    calculatePours: (dose) => {
      const totalWater = Math.min(210, Math.round(dose * 14.3));
      const bloom = Math.min(45, Math.round(dose * 2.8));
      return [
        { step: 1, label: 'Saturación / Bloom Inicial', water_g: bloom, total_water_g: bloom, time: '0:00 - 0:30', description: 'Verter agua a 90°C y remover 3 veces con la paleta.' },
        { step: 2, label: 'Llenado Cámara Compacta', water_g: totalWater - bloom, total_water_g: totalWater, time: '0:30 - 1:15', description: `Completar hasta ${totalWater}g (límite cámara Go). Colocar émbolo para crear vacío.` },
        { step: 3, label: 'Prensado Suave', water_g: 0, total_water_g: totalWater, time: '1:15 - 1:45', description: 'Presionar lentamente durante 30 segundos hasta escuchar el primer silbido.' }
      ];
    },
    steps: [
      'Colocar filtro de papel en la tapa de la AeroPress Go y enjuagar con agua caliente.',
      'Añadir 14g de café recién molido a granulometría medio-fina (1.8.5 en J-Max).',
      'Verter agua a 90°C en dos fases respetando el límite de la cámara compacta.',
      'Colocar émbolo en la parte superior para retener el líquido por vacío.',
      'A 1:15 min, prensar suave y uniformemente durante 30 segundos hasta 1:45 min.'
    ],
    notes: 'Taza con balance sobresaliente, textura jugosa, acidez cítrica redonda y dulzor de caramelo.'
  },
  {
    id: 'scott-rao-pulsar-mini',
    name: 'Scott Rao Pulsar Mini',
    author: 'Scott Rao (Consultor & Autor)',
    method: 'NextLevel Pulsar Mini',
    description: 'Inmersión inicial con válvula cerrada y WWDT suave, seguida de percolación continua con tapa de dispersión.',
    ratio: '1:16.67',
    ratioVal: 16.67,
    defaultDose: 18,
    temperature: 94,
    brewTime: '3:30 - 3:45 min',
    grind: 'Media No-Bypass (Rao)',
    grindMicrons: 800,
    grinderSettings: {
      ...get8GrinderSettingsForMicrons(800, false, true),
      jmax: { rot: 2, num: 4, click: 5, text: '2.4.5 (~800 µm)' },
      femobook: { clicks: 70, text: '70 clics (~1.8 Rot.)' },
      comandante: { clicks: 25, text: '25 clics' }
    },
    calculatePours: (dose) => {
      const totalWater = Math.round(dose * (300 / 18));
      const bloom = Math.round(dose * (60 / 18));
      const pour1 = Math.round(dose * (120 / 18));
      const pour2 = totalWater - bloom - pour1;
      return [
        {
          step: 1,
          label: 'Bloom e Inmersión + WWDT (Válvula Cerrada)',
          water_g: bloom,
          total_water_g: bloom,
          time: '0:00 - 0:45',
          valve: 'closed',
          description: `Con válvula cerrada, verter ${bloom}g de agua a 94°C y realizar agitación suave con aguja WWDT para saturar homogéneamente sin compactar.`
        },
        {
          step: 2,
          label: '1º Vertido de Percolación (Válvula Abierta)',
          water_g: pour1,
          total_water_g: bloom + pour1,
          time: '0:45 - 2:00',
          valve: 'open',
          description: `Abrir válvula por completo y verter ${pour1}g a través de la tapa de dispersión manteniendo un nivel suave sobre la cama.`
        },
        {
          step: 3,
          label: '2º Vertido Final (Válvula Abierta)',
          water_g: pour2,
          total_water_g: totalWater,
          time: '2:00 - 3:45',
          valve: 'open',
          description: `Verter los últimos ${pour2}g hasta alcanzar ${totalWater}g y dejar drenar completamente hasta cama plana.`
        }
      ];
    },
    steps: [
      'Cerrar la válvula completamente y colocar filtro de papel humedecido en el Pulsar Mini.',
      'Añadir 18g de café molido medio (~800 µm) y nivelar con cuidado.',
      'Verter 60g de agua a 94°C y hacer WWDT suave por 15s para desgasificación uniforme sin compactar.',
      'A los 0:45 abrir la válvula por completo y verter 120g sobre la tapa de dispersión (hasta 180g).',
      'A los 2:00 verter los últimos 120g hasta 300g y esperar a que el lecho drene completamente con lecho plano.'
    ],
    notes: 'Protocolo estándar Rao sin bypass: taza limpia, balance acidez-dulzor sobresaliente y reproducibilidad perfecta.'
  },
  {
    id: 'hoffmann-v60-1cup',
    name: 'Hoffmann Better 1-Cup V60',
    author: 'James Hoffmann (WBrC / Autor)',
    method: 'V60 (Filtrado)',
    description: 'Cinco pulsos iguales de 50g para mantener alta temperatura térmica y dulzor uniforme en dosis individuales.',
    ratio: '1:16.7',
    ratioVal: 16.67,
    defaultDose: 15,
    temperature: 94,
    brewTime: '3:00 min',
    grind: 'Media-Fina (Hoffmann 1-Cup)',
    grindMicrons: 690,
    grinderSettings: get8GrinderSettingsForMicrons(690),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 15;
      const totalWater = Math.round(safeDose * (250 / 15));
      const pulse = Math.round(totalWater / 5);
      const last = totalWater - pulse * 4;
      return [
        { step: 1, phase_type: 'bloom', label: '1º Pulso Bloom + Swirl', water_g: pulse, total_water_g: pulse, time: '0:00 - 0:45', description: `Verter ${pulse}g, hacer swirl firme y esperar hasta 0:45.` },
        { step: 2, phase_type: 'pour', label: '2º Pulso (40%)', water_g: pulse, total_water_g: pulse * 2, time: '0:45 - 1:10', description: `Verter otros ${pulse}g en espiral en ~15s.` },
        { step: 3, phase_type: 'pour', label: '3º Pulso (60%)', water_g: pulse, total_water_g: pulse * 3, time: '1:10 - 1:35', description: 'Mantener el nivel del agua constante con vertido suave.' },
        { step: 4, phase_type: 'pour', label: '4º Pulso (80%)', water_g: pulse, total_water_g: pulse * 4, time: '1:35 - 2:00', description: 'Evitar tocar paredes de papel.' },
        { step: 5, phase_type: 'pour', label: '5º Pulso & Drenado', water_g: last, total_water_g: totalWater, time: '2:00 - 3:00', description: `Completar hasta ${totalWater}g, swirl sutil y dejar drenar plano.` }
      ];
    },
    steps: [
      'Enjuagar filtro V60 con agua caliente.',
      'Pesar 15g de café medio-fino (690 µm).',
      'Ejecutar 5 pulsos de 20% cada ~25s hasta completar 250g.',
      'Swirl final suave y drenado completo alrededor de 3:00 min.'
    ],
    notes: 'Máxima dulzura y repetibilidad en porciones de 1 taza con tuestes medios y claros.'
  },
  {
    id: 'lance-hedrick-121-v60',
    name: 'Lance Hedrick 1-2-1 V60',
    author: 'Lance Hedrick',
    method: 'V60 (Filtrado)',
    description: 'Bloom largo (hasta 2 minutos opcional o 60s) seguido de un único vertido laminar de alta claridad.',
    ratio: '1:16.5',
    ratioVal: 16.5,
    defaultDose: 15,
    temperature: 93,
    brewTime: '2:35 min',
    grind: 'Media-Fina Laminar (Hedrick)',
    grindMicrons: 730,
    grinderSettings: get8GrinderSettingsForMicrons(730),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 15;
      const totalWater = Math.round(safeDose * 16.5);
      const bloom = Math.round(safeDose * 3);
      return [
        { step: 1, phase_type: 'bloom', label: 'Bloom Extendido + Excavación', water_g: bloom, total_water_g: bloom, time: '0:00 - 1:00', description: `Verter ${bloom}g (3x dosis), excavar suavemente con cuchara y reposar.` },
        { step: 2, phase_type: 'pour', label: 'Vertido Único Laminar', water_g: totalWater - bloom, total_water_g: totalWater, time: '1:00 - 1:50', description: `Verter suavemente hasta ${totalWater}g desde baja altura (5-6 ml/s) sin agitar.` },
        { step: 3, phase_type: 'drawdown', label: 'Caída Final', water_g: 0, total_water_g: totalWater, time: '1:50 - 2:35', description: 'Un swirl mínimo para nivelar la cama durante el drenado.' }
      ];
    },
    steps: [
      'Moler a ~730 µm para flujo rápido y claridad limpia.',
      'Bloom de 3x la dosis durante 1 minuto con agitación gentil.',
      'Un solo vertido continuo centrado sin turbulencias excesivas.'
    ],
    notes: 'Ideal para Geishas, Sidras y cafés florales donde se prioriza separación de notas sin amargor.'
  },
  {
    id: 'tetsu-devil-switch',
    name: 'Tetsu Kasuya Devil Switch',
    author: 'Tetsu Kasuya (2023)',
    method: 'Hario Switch',
    description: 'Percolación caliente inicial seguida de inmersión cerrada a baja temperatura (70°C) para dulzor extremo.',
    ratio: '1:14',
    ratioVal: 14,
    defaultDose: 20,
    temperature: 93,
    brewTime: '2:50 min',
    grind: 'Media-Fina Híbrida (Switch)',
    grindMicrons: 680,
    grinderSettings: get8GrinderSettingsForMicrons(680),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 20;
      const totalWater = Math.round(safeDose * 14);
      const p1 = Math.round(totalWater * 0.21);
      const p2 = Math.round(totalWater * 0.21);
      const p3 = totalWater - p1 - p2;
      return [
        { step: 1, phase_type: 'bloom', label: 'Bloom Abierto 93°C', valve: 'open', temp_c: 93, water_g: p1, total_water_g: p1, time: '0:00 - 0:30', description: 'Switch abierto: verter primer tercio caliente.' },
        { step: 2, phase_type: 'pour', label: '2º Vertido Abierto 93°C', valve: 'open', temp_c: 93, water_g: p2, total_water_g: p1 + p2, time: '0:30 - 1:15', description: 'Switch abierto: completar extracción de acidez y aroma.' },
        { step: 3, phase_type: 'steep', label: 'Inmersión Cerrada a 70°C', valve: 'closed', temp_c: 70, water_g: p3, total_water_g: totalWater, time: '1:15 - 1:55', description: 'Cerrar switch, verter agua templada a 70°C e infusionar 40s.' },
        { step: 4, phase_type: 'drawdown', label: 'Apertura Final Switch', valve: 'open', temp_c: 70, water_g: 0, total_water_g: totalWater, time: '1:55 - 2:50', description: 'Abrir switch y dejar drenar por completo.' }
      ];
    },
    steps: [
      'Preparar dos teteras o enfriar agua restante a 70°C tras los vertidos iniciales.',
      'Con válvula abierta, verter dos pulsos a 93°C hasta 1:15.',
      'Cerrar válvula y verter agua a 70°C para inmersión de 40s.',
      'Abrir a 1:55 y servir taza súper dulce libre de astringencia.'
    ],
    notes: 'Extrae ácidos y compuestos dulces en caliente sin arrastrar taninos amargos al final.'
  },
  {
    id: 'coffee-chronicler-switch',
    name: 'Coffee Chronicler Hybrid Switch',
    author: 'Asser Christensen',
    method: 'Hario Switch',
    description: '50% del agua por percolación abierta y 50% por inmersión cerrada en una receta simple y consistente.',
    ratio: '1:16',
    ratioVal: 16,
    defaultDose: 15,
    temperature: 93,
    brewTime: '2:45 min',
    grind: 'Media (Hybrid Switch)',
    grindMicrons: 720,
    grinderSettings: get8GrinderSettingsForMicrons(720),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 15;
      const totalWater = Math.round(safeDose * 16);
      const half = Math.round(totalWater * 0.5);
      return [
        { step: 1, phase_type: 'pour', label: '1ª Mitad Percolación (Abierta)', valve: 'open', water_g: half, total_water_g: half, time: '0:00 - 0:45', description: `Switch abierto: verter ${half}g lentamente en espiral.` },
        { step: 2, phase_type: 'steep', label: '2ª Mitad Inmersión (Cerrada)', valve: 'closed', water_g: totalWater - half, total_water_g: totalWater, time: '0:45 - 2:00', description: `Cerrar switch, completar hasta ${totalWater}g y dejar reposar.` },
        { step: 3, phase_type: 'drawdown', label: 'Drenado Final (Abierta)', valve: 'open', water_g: 0, total_water_g: totalWater, time: '2:00 - 2:45', description: 'Abrir válvula al 100% hasta completar la caída.' }
      ];
    },
    steps: [
      'Abrir válvula del Hario Switch y verter 50% del agua (0:00-0:45).',
      'Cerrar válvula, verter el 50% restante y dejar en inmersión hasta 2:00.',
      'Abrir válvula a los 2:00 min y servir alrededor de 2:45.'
    ],
    notes: 'Combina claridad limpia de filtro con el cuerpo sedoso de una prensa.'
  },
  {
    id: 'george-howell-kalita',
    name: 'Kalita Wave 185 Clásica (Pulsos)',
    author: 'George Howell',
    method: 'Kalita Wave',
    description: 'Tres pulsos simétricos tras el bloom manteniendo la cama plana sobre el fondo ondulado del Wave.',
    ratio: '1:16',
    ratioVal: 16,
    defaultDose: 15,
    temperature: 93,
    brewTime: '3:00 min',
    grind: 'Media (Kalita Wave)',
    grindMicrons: 760,
    grinderSettings: get8GrinderSettingsForMicrons(760),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 15;
      const totalWater = Math.round(safeDose * 16);
      const bloom = Math.min(60, Math.round(safeDose * 3));
      const rem = totalWater - bloom;
      const p1 = Math.round(rem / 3);
      const p2 = Math.round(rem / 3);
      const p3 = rem - p1 - p2;
      return [
        { step: 1, phase_type: 'bloom', label: 'Bloom Central', water_g: bloom, total_water_g: bloom, time: '0:00 - 0:40', description: 'Humedecer todo el lecho plano sin agitar bruscamente.' },
        { step: 2, phase_type: 'pour', label: '1º Pulso Wave', water_g: p1, total_water_g: bloom + p1, time: '0:40 - 1:15', description: 'Verter en círculos cerrados al centro.' },
        { step: 3, phase_type: 'pour', label: '2º Pulso Wave', water_g: p2, total_water_g: bloom + p1 + p2, time: '1:15 - 1:50', description: 'Mantener columna estable en el Wave.' },
        { step: 4, phase_type: 'pour', label: '3º Pulso & Drenado', water_g: p3, total_water_g: totalWater, time: '1:50 - 3:00', description: 'Completar el agua total y esperar caída uniforme.' }
      ];
    },
    steps: [
      'Enjuagar filtro Wave sin aplastar las ondas laterales.',
      'Bloom de 40s seguido de 3 pulsos regulares centrados.',
      'Mantener caudal suave para evitar obstruir los 3 orificios del fondo.'
    ],
    notes: 'Dulzor redondo, baja astringencia y consistencia muy tolerante al vertido.'
  },
  {
    id: 'origami-cone-clarity',
    name: 'Origami Claridad Floral',
    author: 'BeanTag Especialidad',
    method: 'Origami',
    description: 'Protocolo cónico aprovechando las 20 nervaduras para extracción rápida, limpia y súper aromática.',
    ratio: '1:16.2',
    ratioVal: 16.2,
    defaultDose: 15,
    temperature: 93,
    brewTime: '2:35 min',
    grind: 'Media-Fina (Origami 20 canales)',
    grindMicrons: 680,
    grinderSettings: get8GrinderSettingsForMicrons(680),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 15;
      const totalWater = Math.round(safeDose * 16.2);
      const bloom = Math.round(safeDose * 3);
      const p1 = Math.round((totalWater - bloom) * 0.55);
      const p2 = totalWater - bloom - p1;
      return [
        { step: 1, phase_type: 'bloom', label: 'Bloom Cónico', water_g: bloom, total_water_g: bloom, time: '0:00 - 0:35', description: 'Saturación suave y ligera inclinación.' },
        { step: 2, phase_type: 'pour', label: '1º Vertido Rápido', water_g: p1, total_water_g: bloom + p1, time: '0:35 - 1:20', description: 'Vertido laminar centrado aprovechando flujo veloz.' },
        { step: 3, phase_type: 'pour', label: '2º Vertido Final', water_g: p2, total_water_g: totalWater, time: '1:20 - 2:00', description: 'Completar al centro y dejar drenar limpio.' },
        { step: 4, phase_type: 'drawdown', label: 'Drenado Origami', water_g: 0, total_water_g: totalWater, time: '2:00 - 2:35', description: 'Dejar caer hasta cama uniforme.' }
      ];
    },
    steps: [
      'Usar filtro cónico V60 bien adherido a las paredes del Origami.',
      'Moler ligeramente más fino que en V60 (680 µm) por el mayor drenaje.',
      'Completar dos vertidos laminares cerrando alrededor de 2:35 min.'
    ],
    notes: 'Acidez vibrante, flores limpias y final cristalino.'
  },
  {
    id: 'hoffmann-french-press',
    name: 'Hoffmann Ultimate French Press',
    author: 'James Hoffmann',
    method: 'Prensa Francesa',
    description: 'Inmersión prolongada sin prensar al fondo para lograr una prensa francesa sin barro y de cuerpo sedoso.',
    ratio: '1:16.5',
    ratioVal: 16.5,
    defaultDose: 20,
    temperature: 95,
    brewTime: '9:00 min',
    grind: 'Media-Gruesa (Hoffmann Prensa)',
    grindMicrons: 920,
    grinderSettings: get8GrinderSettingsForMicrons(920),
    calculatePours: (dose) => {
      const safeDose = parseFloat(dose) || 20;
      const totalWater = Math.round(safeDose * 16.5);
      return [
        { step: 1, phase_type: 'pour', label: 'Vertido Total 95°C', water_g: totalWater, total_water_g: totalWater, time: '0:00 - 0:30', description: `Verter ${totalWater}g mojando toda la cama.` },
        { step: 2, phase_type: 'steep', label: 'Inmersión 4 min', water_g: 0, total_water_g: totalWater, time: '0:30 - 4:00', description: 'Reposar sin tapa o sin bajar el émbolo.' },
        { step: 3, phase_type: 'agitation', label: 'Romper Costra y Desespumar', water_g: 0, total_water_g: totalWater, time: '4:00 - 5:00', description: 'Remover la superficie suavemente y retirar toda la espuma flotante.' },
        { step: 4, phase_type: 'press', label: 'Decantación y Servido Limpio', water_g: 0, total_water_g: totalWater, time: '5:00 - 9:00', description: 'Esperar 4 min a que decanten finos, apoyar el émbolo en la superficie y servir despacio.' }
      ];
    },
    steps: [
      'Verter todo el agua caliente a 95°C sobre café molido medio-grueso.',
      'A los 4:00 min, romper costra y retirar espuma/partículas flotantes con cuchara.',
      'Esperar 4-5 minutos más a que sedimenten los finos en el fondo.',
      'Apoyar el filtro justo en la superficie sin comprimir y servir con calma.'
    ],
    notes: 'Todo el cuerpo de la inmersión clásica pero con limpieza sorprendente en taza.'
  }
];
