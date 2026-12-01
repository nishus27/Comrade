export const NOT_IMPLEMENTED_MESSAGE = 'Not implemented yet.';

/**
 * Honest placeholder result for Phase 1 services.
 * Callers must not treat this as a successful recognition, detection, or transcription.
 *
 * @typedef {Object} NotImplementedResult
 * @property {false} implemented
 * @property {'not_implemented'} status
 * @property {string} message
 */

/**
 * @param {string} moduleName
 * @returns {NotImplementedResult}
 */
export function notImplemented(moduleName) {
  return Object.freeze({
    implemented: false,
    status: 'not_implemented',
    message: `${moduleName}: ${NOT_IMPLEMENTED_MESSAGE}`,
  });
}
