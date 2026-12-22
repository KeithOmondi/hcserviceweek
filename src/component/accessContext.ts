// src/component/accessContext.ts
//
// Whether the server currently asks for today's access code. It can be switched off on the server; then the app
// opens straight away and there is nothing to "leave".

import { createContext, useContext } from 'react';

export const AccessContext = createContext<{ codeRequired: boolean }>({ codeRequired: true });

export const useAccess = () => useContext(AccessContext);
