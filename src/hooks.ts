import { useEffect, useState } from "react";
import { errorMessage, getEntities, getEntityDetails } from "./services/dataverse";
import type { EntityDetails, EntityInfo } from "./services/types";

export interface AsyncState<T> {
    data?: T;
    error?: string;
    loading: boolean;
}

export function useEntityDetails(logicalName: string | undefined): AsyncState<EntityDetails> {
    const [state, setState] = useState<AsyncState<EntityDetails>>({ loading: !!logicalName });
    useEffect(() => {
        if (!logicalName) {
            setState({ loading: false });
            return;
        }
        let alive = true;
        setState((s) => ({ loading: true, data: s.data?.entity.logicalName === logicalName ? s.data : undefined }));
        getEntityDetails(logicalName).then(
            (data) => alive && setState({ data, loading: false }),
            (e) => alive && setState({ error: errorMessage(e), loading: false }),
        );
        return () => {
            alive = false;
        };
    }, [logicalName]);
    return state;
}

export function useEntities(reloadKey: number): AsyncState<EntityInfo[]> {
    const [state, setState] = useState<AsyncState<EntityInfo[]>>({ loading: true });
    useEffect(() => {
        let alive = true;
        setState({ loading: true });
        getEntities().then(
            (data) => alive && setState({ data, loading: false }),
            (e) => alive && setState({ error: errorMessage(e), loading: false }),
        );
        return () => {
            alive = false;
        };
    }, [reloadKey]);
    return state;
}

export function useDebounced<T>(value: T, ms: number): T {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}

/** Load details for several tables at once (cached); missing ones are simply absent from the map. */
export function useManyDetails(names: string[]): Map<string, EntityDetails> {
    const key = [...new Set(names.filter(Boolean))].sort().join(",");
    const [map, setMap] = useState<Map<string, EntityDetails>>(new Map());
    useEffect(() => {
        let alive = true;
        const list = key ? key.split(",") : [];
        Promise.all(list.map((n) => getEntityDetails(n).catch(() => undefined))).then((res) => {
            if (!alive) return;
            const m = new Map<string, EntityDetails>();
            res.forEach((d) => d && m.set(d.entity.logicalName, d));
            setMap(m);
        });
        return () => {
            alive = false;
        };
    }, [key]);
    return map;
}
