window.__ModuleLoader__.load({
  id: 'dsh-refract-studio',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const KIND = 'refract-studio';
    // Generated at pack time by scripts/build-client.mjs from the same assets the
    // tools export. Keeping the page in the bundle lets the right-sidebar tab
    // use a srcDoc iframe (the rightbar rejects same-origin iframe URLs).
    const EDITOR_HTML = __EDITOR_HTML__;

    const S = {
      button: {
        height: 26, padding: '0 9px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 6,
        background: 'transparent', color: 'var(--dsw-alias-label-secondary)', fontSize: 11,
        fontWeight: 600, cursor: 'pointer', letterSpacing: '.02em', whiteSpace: 'nowrap',
      },
      wrap: { position: 'relative', height: '100%', minHeight: 0, display: 'flex', flex: '1 1 auto', background: '#f1eee9' },
      iframe: { width: '100%', height: '100%', minHeight: 0, border: 0, display: 'block', flex: '1 1 auto', background: '#f1eee9' },
      loading: {
        position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#67646e', fontSize: 12, background: '#f1eee9', pointerEvents: 'none',
      },
    };

    function OpenButton(props) {
      return h('button', {
        type: 'button', style: S.button, title: '在右栏打开折光编辑器', 'aria-label': '打开折光编辑器',
        onClick: () => { if (typeof props.openRefract === 'function') props.openRefract(); },
      }, '折光');
    }

    function EditorPane() {
      const [loaded, setLoaded] = React.useState(false);
      return h('div', { style: S.wrap },
        h('iframe', {
          title: '折光编辑器', srcDoc: EDITOR_HTML, style: S.iframe, referrerPolicy: 'no-referrer',
          onLoad: () => setLoaded(true),
        }),
        !loaded ? h('div', { style: S.loading }, '正在载入折光编辑器…') : null
      );
    }

    return {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: KIND, kind: KIND, keepMounted: true,
          title: () => '折光编辑',
          guide: [{ id: 'refract', title: () => '折光编辑', description: () => '手机界面模板 · 图层编辑 · 命令栏 · 导出' }],
        }));
        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab', key: KIND,
        }, EditorPane));
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'refract-open', order: -30,
          inject: () => ({ openRefract: () => ctx.sidebarRight.openTab(KIND, {}) }),
        }, OpenButton));
      },
    };
  },
});
