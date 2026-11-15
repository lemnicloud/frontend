import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
const Context = createContext({
  busy: false,
  setBusy: (_key: string, _busy: boolean) => {},
});
export function OperationBusyProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<Record<string, boolean>>({});
  const setBusy = useCallback(
    (key: string, busy: boolean) =>
      setActive((old) => {
        if (!!old[key] === busy) return old;
        const next = { ...old };
        if (busy) next[key] = true;
        else delete next[key];
        return next;
      }),
    [],
  );
  return (
    <Context.Provider value={{ busy: Object.keys(active).length > 0, setBusy }}>
      {children}
    </Context.Provider>
  );
}
export const useOperationBusy = () => useContext(Context);
