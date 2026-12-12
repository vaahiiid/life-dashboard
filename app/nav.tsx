// The menu now lives in the app shell (app/shell.tsx). Pages still call <Nav current="…" />; it renders nothing.
export function Nav(_props: { current: string }) {
  void _props;
  return null;
}
