import { useEffect, useState, useCallback } from "react";
export default function useApiResource(load) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ load: null, data: null, error: null, loading: true });
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) setState({ load, data: null, error: null, loading: true });
      return load(controller.signal);
    }).then(data => {
      if (!controller.signal.aborted) setState({ load, data, loading: false, error: null });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ load, data: null, loading: false, error });
    });
    return () => controller.abort();
  }, [load, attempt]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { ...(state.load === load ? state : { data: null, loading: true, error: null }), retry };
}
