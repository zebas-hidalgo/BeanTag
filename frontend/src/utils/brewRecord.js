const withUnit = (t) => (typeof t === 'number' ? `${t}°C` : (t || null));

/** Lo que se guarda de una taza: el ajuste que se usó y, aparte, el recomendado para la próxima. */
export function buildBrewRecord({ grind, temperature, correction, grinder, brewMode }) {
  return {
    grind,
    temperature: withUnit(temperature),
    next_grind: correction?.newGrindText || grind || null,
    next_temperature: withUnit(correction?.newTemp || temperature),
    grinder: grinder || null,
    brew_mode: brewMode === 'iced' ? 'iced' : 'hot'
  };
}

/** Ajuste con el que conviene empezar la próxima vez que se prepare una receta guardada. */
export function nextBrewOf(recipe) {
  return {
    grind: recipe?.next_grind || recipe?.grind || '',
    temperature: recipe?.next_temperature || recipe?.temperature || null
  };
}

/** Los campos de buildBrewRecord que viajan al servidor. */
export function brewSettings(tuned) {
  const { grind, temperature, next_grind, next_temperature, grinder, brew_mode } = tuned;
  return { grind, temperature: withUnit(temperature), next_grind, next_temperature, grinder, brew_mode };
}
