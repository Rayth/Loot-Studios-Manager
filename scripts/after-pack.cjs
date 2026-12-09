module.exports = async context => (await import('./installer-payload.mjs')).afterPack(context);
