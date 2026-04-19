export {
  type DeclarationType,
  type EngineConfig,
  type Manifest,
  type PineDirectives,
  loadManifest,
  parseDirectives,
  extractSymbols,
  findBodyStart,
  detectDeclarationType,
  buildManifestFromFiles,
  manifestToDict,
  mergeEngines,
} from './merger.js';
