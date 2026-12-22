// Pure helpers for the brew guide: time parsing and stage building (no React).
/**
 * Parses time expressions such as "0:45", "3:30 min", "45s", or raw numbers to seconds.
 */
export function parseTimeToSeconds(timeStr) {
  if (!timeStr) return 0;
  if (typeof timeStr === 'number') return timeStr;
  const str = String(timeStr).trim().toLowerCase();

  const colonMatch = str.match(/(\d+):(\d+)/);
  if (colonMatch) {
    return parseInt(colonMatch[1], 10) * 60 + parseInt(colonMatch[2], 10);
  }

  const secMatch = str.match(/(\d+)\s*(?:s|seg)/);
  if (secMatch) {
    return parseInt(secMatch[1], 10);
  }

  const minMatch = str.match(/(\d+(?:\.\d+)?)\s*min/);
  if (minMatch) {
    return Math.round(parseFloat(minMatch[1]) * 60);
  }

  const num = parseInt(str, 10);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Formats total seconds into MM:SS string.
 */
export function formatTime(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// Gramos de agua que admite cada equipo. Igual que getChamberMaxForMethod en backend/aiEngine.js.
function getChamberMax(method) {
  const m = String(method || '').toLowerCase();
  if (/\baeropress\s*go\b/.test(m)) return 210;
  if (m.includes('aeropress')) return 250;
  if (m.includes('pulsar')) return 400;
  if (m.includes('switch')) return 350;
  return null;
}

/**
 * Nunca pide más agua de la que cabe: el sobrante pasa a un último paso, directo a la taza.
 */
function limitToChamber(stages, max) {
  if (!max) return stages;
  const isBypass = (s) => /bypass/i.test(s.label);
  let inChamber = 0;
  let overflow = 0;
  let running = 0;
  const limited = stages.map((s) => {
    if (isBypass(s)) {
      running += s.water_g;
      return { ...s, total_water_g: running };
    }
    const water = Math.min(s.water_g, max - inChamber);
    const cut = s.water_g - water;
    inChamber += water;
    running += water;
    overflow += cut;
    return {
      ...s,
      water_g: water,
      total_water_g: running,
      description: cut > 0 ? `Vierte solo hasta ${running} g, lo que cabe en el equipo. El resto va al final, directo a la taza.` : s.description
    };
  });
  if (overflow <= 0) return stages;

  const existing = limited.findIndex(isBypass);
  if (existing >= 0) {
    return limited.map((s, i) => (i < existing ? s : {
      ...s,
      water_g: s.water_g + (i === existing ? overflow : 0),
      total_water_g: s.total_water_g + overflow
    }));
  }
  const last = limited[limited.length - 1];
  return [...limited, {
    step: limited.length + 1,
    phase_type: 'bypass',
    label: 'Bypass en Taza',
    description: `Añade ${overflow} g de agua caliente directamente a la taza y remueve.`,
    water_g: overflow,
    total_water_g: running + overflow,
    startSec: last.endSec,
    endSec: last.endSec + 20,
    duration: 20,
    temp_c: null,
    valve: undefined
  }];
}

/**
 * Resolves or decomposes brewing stages strictly aligned with the extraction method.
 */
export function parseStages(recipe) {
  return limitToChamber(buildStages(recipe), getChamberMax(recipe?.method));
}

function buildStages(recipe) {
  const mLower = String(recipe?.method || '').toLowerCase();
  const isEspresso = mLower.includes('espresso');
  const isPulsar = mLower.includes('pulsar');
  const isSwitch = mLower.includes('switch');
  const isKalita = mLower.includes('kalita');
  const isOrigami = mLower.includes('origami');
  const isAeroPress = mLower.includes('aeropress') || /\baeropress\s*go\b/.test(mLower);
  const isFrench = mLower.includes('prensa') || mLower.includes('french');
  const hasValveMethod = isPulsar || isSwitch || mLower.includes('clever');

  // Verify if existing recipe.pours matches the current method (accent-insensitive + phase_type aware)
  const hasValidMethodPours = Array.isArray(recipe?.pours) && recipe.pours.length > 0 && (() => {
    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (isEspresso) {
      return recipe.pours.length <= 3 && !recipe.pours.some(p => norm(p.label).includes('bloom'));
    }
    if (isPulsar) {
      return recipe.pours.some(p => p.valve || norm(`${p.label} ${p.description}`).includes('valvula'));
    }
    if (isSwitch) {
      return recipe.pours.some(p => p.valve || /valvula|switch|inmersion|cerrad|abiert/.test(norm(`${p.label} ${p.description}`)));
    }
    if (isAeroPress) {
      return recipe.pours.some(p => ['press', 'steep', 'agitation'].includes(p.phase_type) || /prens|inmers|agit/.test(norm(`${p.label} ${p.description}`)));
    }
    if (isFrench) {
      return recipe.pours.some(p => ['press', 'steep', 'agitation'].includes(p.phase_type) || /costra|embolo|inmers|reposo|prens/.test(norm(`${p.label} ${p.description}`)));
    }
    return true;
  })();

  if (hasValidMethodPours) {
    let runningWater = 0;
    let runningTime = 0;

    return recipe.pours.map((p, idx) => {
      let startSec = 0;
      let endSec = 0;
      let duration = 0;

      if (typeof p.start_sec === 'number' && typeof p.end_sec === 'number' && p.end_sec > p.start_sec) {
        startSec = p.start_sec;
        endSec = p.end_sec;
        duration = endSec - startSec;
      } else if (typeof p.duration_sec === 'number' && p.duration_sec > 0) {
        duration = p.duration_sec;
        startSec = runningTime;
        endSec = startSec + duration;
      } else if (typeof p.duration === 'number' && p.duration > 0) {
        duration = p.duration;
        startSec = runningTime;
        endSec = startSec + duration;
      } else if (p.time && String(p.time).includes('-')) {
        const parts = String(p.time).split('-');
        const parsedStart = parseTimeToSeconds(parts[0]);
        const parsedEnd = parseTimeToSeconds(parts[1]);
        if (parsedEnd > parsedStart) {
          startSec = parsedStart;
          endSec = parsedEnd;
          duration = endSec - startSec;
        } else {
          duration = Math.max(10, parsedEnd || 30);
          startSec = runningTime;
          endSec = startSec + duration;
        }
      } else if (p.time) {
        const parsed = parseTimeToSeconds(p.time);
        if (parsed > runningTime) {
          startSec = runningTime;
          endSec = parsed;
          duration = endSec - startSec;
        } else {
          duration = Math.max(10, parsed || 30);
          startSec = runningTime;
          endSec = startSec + duration;
        }
      } else {
        duration = 45;
        startSec = runningTime;
        endSec = startSec + duration;
      }

      runningTime = endSec;

      const parsedStep = parseFloat(p.water_g || p.water);
      const totalWater = p.total_water_g !== undefined
        ? parseFloat(p.total_water_g)
        : (runningWater + (Number.isFinite(parsedStep) ? parsedStep : 0));
      const stepWater = Number.isFinite(parsedStep) ? parsedStep : Math.max(0, totalWater - runningWater);
      runningWater = totalWater;

      // Extract valve configuration only for valve-equipped brewers
      let valve = p.valve && p.valve !== 'none' ? p.valve : undefined;
      if (!hasValveMethod) {
        valve = undefined;
      } else if (!valve && isPulsar) {
        valve = idx === 0 ? 'closed' : (idx === 1 ? 'half' : 'open');
      } else if (!valve) {
        const textToScan = `${p.label || ''} ${p.description || ''}`.toLowerCase();
        if (textToScan.includes('cerrad') || textToScan.includes('inmersi') || textToScan.includes('closed')) {
          valve = 'closed';
        } else if (textToScan.includes('media') || textToScan.includes('45%') || textToScan.includes('50%') || textToScan.includes('half')) {
          valve = 'half';
        } else if (textToScan.includes('abiert') || textToScan.includes('percolaci') || textToScan.includes('open')) {
          valve = 'open';
        }
      }

      return {
        step: p.step || idx + 1,
        phase_type: p.phase_type || null,
        label: p.label || p.title || `Fase ${idx + 1}`,
        description: p.description || '',
        water_g: stepWater,
        total_water_g: totalWater,
        startSec,
        endSec,
        duration: Math.max(5, duration),
        temp_c: Number.isFinite(Number(p.temp_c)) ? Math.round(Number(p.temp_c)) : null,
        valve
      };
    });
  }

  // Compute method-specific brewing curves
  const dose = parseFloat(recipe?.dose_in_g) || (isEspresso || isPulsar ? 18 : (isAeroPress ? 14 : 15));
  const ratioNum = parseFloat(String(recipe?.ratio || '').replace('1:', '')) || (isEspresso ? 2.0 : (isPulsar ? 16.67 : (isAeroPress ? 14.3 : 15.0)));
  const totalWater = parseFloat(recipe?.water_total_g) || Math.round(dose * ratioNum) || (isEspresso ? 36 : 250);
  const totalBrewSec = parseTimeToSeconds(recipe?.brew_time) || (isEspresso ? 28 : (isAeroPress ? 105 : (isFrench ? 300 : (isPulsar ? 210 : 180))));

  // 1. ESPRESSO (Pre-infusión 2-3 bar -> Rampa 9 bar -> Corte)
  if (isEspresso) {
    const preinfusionSec = Math.min(8, Math.max(4, Math.round(totalBrewSec * 0.2)));
    const extractionSec = Math.max(15, totalBrewSec - preinfusionSec);
    return [
      {
        step: 1,
        label: 'Pre-infusión (2-3 Bar)',
        description: 'Baja presión suave para saturar homogéneamente la pastilla y evitar canalización.',
        water_g: 2,
        total_water_g: 2,
        startSec: 0,
        endSec: preinfusionSec,
        duration: preinfusionSec
      },
      {
        step: 2,
        label: 'Extracción Principal (9 Bar)',
        description: 'Presión constante en cola de ratón con crema densa hasta rendimiento objetivo.',
        water_g: Math.max(0, totalWater - 2),
        total_water_g: totalWater,
        startSec: preinfusionSec,
        endSec: totalBrewSec,
        duration: extractionSec
      }
    ];
  }

  // 2. NEXTLEVEL PULSAR MINI (3 Fases Canónicas de Válvula)
  if (isPulsar) {
    const bloomWater = Math.round(dose * (60 / 18)) || Math.round(totalWater * 0.2);
    const remainingWater = Math.max(0, totalWater - bloomWater);
    const pulse1Water = Math.round(dose * (120 / 18)) || Math.round(remainingWater * 0.5);
    const pulse2Water = Math.max(0, remainingWater - pulse1Water);

    const bloomSec = 45;
    const pulse1Sec = 60; // 0:45 a 1:45 (60s)
    const pulse2Sec = Math.max(45, totalBrewSec - (bloomSec + pulse1Sec));

    return [
      {
        step: 1,
        label: 'Bloom e Inmersión (Válvula CERRADA)',
        description: 'Verter con tapa de dispersión y válvula cerrada para desgasificar CO₂ sin fugas.',
        water_g: bloomWater,
        total_water_g: bloomWater,
        startSec: 0,
        endSec: bloomSec,
        duration: bloomSec,
        valve: 'closed'
      },
      {
        step: 2,
        label: '1º Vertido Percolación (Válvula MEDIA 50%)',
        description: 'Abrir válvula al 50% (~2-2.5 ml/s) manteniendo la columna de agua estable.',
        water_g: pulse1Water,
        total_water_g: bloomWater + pulse1Water,
        startSec: bloomSec,
        endSec: bloomSec + pulse1Sec,
        duration: pulse1Sec,
        valve: 'half'
      },
      {
        step: 3,
        label: '2º Vertido & Caída Final (Válvula 100% ABIERTA)',
        description: 'Verter el agua restante y abrir válvula al 100% para un drenaje completo y limpio.',
        water_g: pulse2Water,
        total_water_g: totalWater,
        startSec: bloomSec + pulse1Sec,
        endSec: totalBrewSec,
        duration: pulse2Sec,
        valve: 'open'
      }
    ];
  }

  // 2B. HARIO SWITCH (Híbrido Percolación + Inmersión)
  if (isSwitch) {
    const bloomWater = Math.min(60, Math.round(dose * 3)) || Math.round(totalWater * 0.2);
    const openPourWater = Math.round((totalWater - bloomWater) * 0.5);
    const steepPourWater = Math.max(0, totalWater - bloomWater - openPourWater);
    return [
      {
        step: 1,
        label: 'Bloom en Percolación (Válvula ABIERTA)',
        description: 'Vierte en espiral con el switch abajo (abierto) para pre-infusión limpia.',
        water_g: bloomWater,
        total_water_g: bloomWater,
        startSec: 0,
        endSec: 45,
        duration: 45,
        valve: 'open'
      },
      {
        step: 2,
        label: '1º Vertido Abierto (Válvula ABIERTA)',
        description: 'Vierte suavemente manteniendo la válvula abierta para claridad aromática.',
        water_g: openPourWater,
        total_water_g: bloomWater + openPourWater,
        startSec: 45,
        endSec: 90,
        duration: 45,
        valve: 'open'
      },
      {
        step: 3,
        label: 'Inmersión Completa (Válvula CERRADA)',
        description: 'Cierra el switch, completa el agua y deja infusionar para dulzor y cuerpo.',
        water_g: steepPourWater,
        total_water_g: totalWater,
        startSec: 90,
        endSec: 150,
        duration: 60,
        valve: 'closed'
      },
      {
        step: 4,
        label: 'Liberación y Drenado (Válvula ABIERTA)',
        description: 'Abre la válvula para liberar la infusión hasta obtener una cama plana.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: 150,
        endSec: Math.max(185, totalBrewSec),
        duration: Math.max(35, totalBrewSec - 150),
        valve: 'open'
      }
    ];
  }

  // 2C. KALITA WAVE (Fondo plano: pulsos constantes para lecho nivelado)
  if (isKalita) {
    const bloomW = Math.min(60, Math.round(dose * 3));
    const rem = Math.max(0, totalWater - bloomW);
    const pulse = Math.round(rem / 3);
    const pulseLast = Math.max(0, rem - pulse * 2);
    return [
      { step: 1, label: 'Bloom Plano', description: 'Satura parejo sobre las 3 perforaciones del fondo plano.', water_g: bloomW, total_water_g: bloomW, startSec: 0, endSec: 40, duration: 40 },
      { step: 2, label: '1º Pulso Wave', description: 'Círculos suaves desde el centro manteniendo nivel bajo y estable.', water_g: pulse, total_water_g: bloomW + pulse, startSec: 40, endSec: 80, duration: 40 },
      { step: 3, label: '2º Pulso Wave', description: 'Segundo pulso manteniendo altura uniforme sin mojar las ondas de papel.', water_g: pulse, total_water_g: bloomW + pulse * 2, startSec: 80, endSec: 120, duration: 40 },
      { step: 4, label: '3º Pulso & Drenado', description: 'Completa el agua objetivo y deja drenar en cama completamente plana.', water_g: pulseLast, total_water_g: totalWater, startSec: 120, endSec: Math.max(180, totalBrewSec), duration: Math.max(60, totalBrewSec - 120) }
    ];
  }

  // 2D. ORIGAMI (20 canales: flujo rápido laminar)
  if (isOrigami) {
    const bloomW = Math.min(60, Math.round(dose * 3));
    const rem = Math.max(0, totalWater - bloomW);
    const p1 = Math.round(rem * 0.55);
    const p2 = Math.max(0, rem - p1);
    return [
      { step: 1, label: 'Bloom Rápido Origami', description: 'Humectación homogénea en cono de 20 canales.', water_g: bloomW, total_water_g: bloomW, startSec: 0, endSec: 35, duration: 35 },
      { step: 2, label: '1º Vertido Central', description: 'Vertido laminar centrado (5 g/s) aprovechando la aireación lateral.', water_g: p1, total_water_g: bloomW + p1, startSec: 35, endSec: 80, duration: 45 },
      { step: 3, label: '2º Vertido Suave', description: 'Completa el agua sin exceso de turbulencia.', water_g: p2, total_water_g: totalWater, startSec: 80, endSec: 120, duration: 40 },
      { step: 4, label: 'Drenado Limpio', description: 'Drenado ágil por los canales hasta secar levemente la cama.', water_g: 0, total_water_g: totalWater, startSec: 120, endSec: Math.max(155, totalBrewSec), duration: Math.max(35, totalBrewSec - 120) }
    ];
  }

  // 3. AEROPRESS / AEROPRESS GO (Inmersión, Agitación, Vacío, Prensado)
  if (isAeroPress) {
    const pourSec = 15;
    const stirSec = 15;
    const steepSec = Math.max(30, totalBrewSec - (pourSec + stirSec + 30));
    const pressSec = 30;

    return [
      {
        step: 1,
        label: 'Vertido Rápido de Inmersión',
        description: 'Verter todo el agua rápidamente sobre el café para una saturación instantánea.',
        water_g: totalWater,
        total_water_g: totalWater,
        startSec: 0,
        endSec: pourSec,
        duration: pourSec
      },
      {
        step: 2,
        label: 'Agitación Activa (Turbulencia)',
        description: 'Remover vigorosamente en cruz con la espátula para disolver grumos.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: pourSec,
        endSec: pourSec + stirSec,
        duration: stirSec
      },
      {
        step: 3,
        label: 'Inmersión & Sello de Vacío',
        description: 'Colocar el émbolo en la parte superior para frenar el goteo y reposar.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: pourSec + stirSec,
        endSec: pourSec + stirSec + steepSec,
        duration: steepSec
      },
      {
        step: 4,
        label: 'Prensado Suave y Constante',
        description: 'Presionar suavemente hacia abajo durante 30s hasta el primer siseo de aire.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: pourSec + stirSec + steepSec,
        endSec: totalBrewSec,
        duration: pressSec
      }
    ];
  }

  // 4. PRENSA FRANCESA (Inmersión Total, Romper Costra, Prensa)
  if (isFrench) {
    const pourSec = 30;
    const steepSec = 210; // Hasta 4:00
    const crustSec = 60;  // 4:00 - 5:00
    const plungeSec = Math.max(30, totalBrewSec - (pourSec + steepSec + crustSec));

    return [
      {
        step: 1,
        label: 'Vertido Total y Saturación',
        description: 'Verter el 100% del agua enérgicamente humectando todo el lecho de molienda gruesa.',
        water_g: totalWater,
        total_water_g: totalWater,
        startSec: 0,
        endSec: pourSec,
        duration: pourSec
      },
      {
        step: 2,
        label: 'Inmersión y Reposo',
        description: 'Colocar la tapa sin bajar el émbolo y dejar infusionar en reposo total.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: pourSec,
        endSec: pourSec + steepSec,
        duration: steepSec
      },
      {
        step: 3,
        label: 'Romper Costra & Desespumar',
        description: 'Romper la costra superficial con dos cucharas y retirar la espuma e impurezas flotantes.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: pourSec + steepSec,
        endSec: pourSec + steepSec + crustSec,
        duration: crustSec
      },
      {
        step: 4,
        label: 'Prensado Superficial y Servido',
        description: 'Bajar el émbolo solo hasta el nivel del líquido sin comprimir la torta de café.',
        water_g: 0,
        total_water_g: totalWater,
        startSec: pourSec + steepSec + crustSec,
        endSec: totalBrewSec,
        duration: plungeSec
      }
    ];
  }

  // 5. V60, CHEMEX, KALITA (Filtrados / Pour-Over Estándar)
  const bloomSec = Math.min(45, Math.max(30, Math.round(totalBrewSec * 0.25)));
  const bloomWater = Math.min(65, Math.round(dose * 3)) || Math.round(totalWater * 0.2);
  const remainingWater = Math.max(0, totalWater - bloomWater);
  const pour1Water = Math.round(remainingWater * 0.55);
  const pour2Water = Math.max(0, remainingWater - pour1Water);

  const pour1Sec = Math.round(totalBrewSec * 0.35);
  const pour2Sec = Math.round(totalBrewSec * 0.25);
  const finalSec = Math.max(15, totalBrewSec - (bloomSec + pour1Sec + pour2Sec));

  return [
    {
      step: 1,
      label: 'Bloom & Pre-infusión',
      description: 'Humectación total en espiral suave asegurando desgasificación homogénea de CO₂.',
      water_g: bloomWater,
      total_water_g: bloomWater,
      startSec: 0,
      endSec: bloomSec,
      duration: bloomSec
    },
    {
      step: 2,
      label: '1º Vertido Principal',
      description: 'Espirales concéntricas desde el centro a 4-5 g/s para extraer dulzor y acidez viva.',
      water_g: pour1Water,
      total_water_g: bloomWater + pour1Water,
      startSec: bloomSec,
      endSec: bloomSec + pour1Sec,
      duration: pour1Sec
    },
    {
      step: 3,
      label: '2º Vertido de Desarrollo',
      description: 'Vertido centrado y suave para equilibrar concentración y redondear el cuerpo.',
      water_g: pour2Water,
      total_water_g: totalWater,
      startSec: bloomSec + pour1Sec,
      endSec: bloomSec + pour1Sec + pour2Sec,
      duration: pour2Sec
    },
    {
      step: 4,
      label: 'Caída Final & Drenaje',
      description: 'Drenaje por gravedad hasta formar una cama de café completamente plana y uniforme.',
      water_g: 0,
      total_water_g: totalWater,
      startSec: bloomSec + pour1Sec + pour2Sec,
      endSec: totalBrewSec,
      duration: finalSec
    }
  ];
}
