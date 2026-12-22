import { createContext, useContext } from 'react';

// 'python' | 'browser' | 'connecting'
export const EngineContext = createContext('connecting');

/** TIFF can only be decoded by the Python engine. */
export function useTiffSupport() {
  return useContext(EngineContext) === 'python';
}
