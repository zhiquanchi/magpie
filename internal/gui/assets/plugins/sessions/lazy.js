// Light registration for Sessions: its client is imported on first visit only.
magpie.lazyPage({
  id: "sessions",
  key: "sessions",
  title: "Sessions",
  group: "Work",
  src: "plugins/sessions/client.js",
}, () => import("/plugins/sessions/client.js"));
