import { createContext, useContext } from "react";
import type { ConnectionInfo, EntityInfo } from "./services/types";

export interface AppCtx {
    entities: EntityInfo[];
    entityByName: Map<string, EntityInfo>;
    connection: ConnectionInfo | null;
    /** Include columns that are hidden from Advanced Find. */
    showAllColumns: boolean;
}

export const AppContext = createContext<AppCtx>({ entities: [], entityByName: new Map(), connection: null, showAllColumns: false });
export const useApp = () => useContext(AppContext);
