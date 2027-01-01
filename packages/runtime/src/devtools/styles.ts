/** Stylesheet for the devtools panel, in its shadow root. */
export const DEVTOOLS_STYLES = `
  /* Without !important, the styles of the app win on the host, and the panel
     inherits them. Fixed, so that it takes no place in the body. */
  :host {
    all: initial !important;
    direction: ltr !important;
    position: fixed !important;
    z-index: 2147483646 !important;
  }
  * { box-sizing: border-box; }
  button { font-family: inherit; }
  .__mdt-panel {
    position: fixed;
    bottom: 16px;
    right: 16px;
    width: 520px;
    height: 520px;
    background: #1a1a2e;
    color: #e0e0e0;
    border: 1px solid #333;
    border-radius: 10px;
    font-family: 'SF Mono', 'Fira Code', 'Cascadia Code', monospace;
    font-size: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.5);
    z-index: 2;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .__mdt-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 12px;
    background: #16213e;
    border-bottom: 1px solid #333;
    cursor: move;
    flex-shrink: 0;
  }
  .__mdt-title {
    font-weight: 600;
    font-size: 13px;
    color: #7ec8e3;
    user-select: none;
  }
  .__mdt-btns { display: flex; gap: 4px; }
  .__mdt-btn {
    background: none;
    border: 1px solid #444;
    color: #aaa;
    padding: 2px 8px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 11px;
  }
  .__mdt-btn:hover { background: #333; color: #fff; }
  .__mdt-btn.active { background: #7ec8e3; color: #16213e; border-color: #7ec8e3; }
  .__mdt-tab-bar {
    display: flex;
    border-bottom: 1px solid #333;
    background: #16213e;
    overflow-x: auto;
    flex-shrink: 0;
  }
  .__mdt-tab-bar::-webkit-scrollbar { height: 0; }
  .__mdt-tab {
    padding: 6px 14px;
    cursor: pointer;
    color: #888;
    font-size: 11px;
    border: none;
    background: none;
    border-bottom: 2px solid transparent;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .__mdt-tab.active { color: #7ec8e3; border-bottom-color: #7ec8e3; }
  .__mdt-tab:hover { color: #ccc; }
  .__mdt-toolbar {
    display: flex;
    gap: 6px;
    padding: 6px 10px;
    border-bottom: 1px solid #222;
    background: #121828;
    flex-shrink: 0;
    align-items: center;
  }
  .__mdt-toolbar input {
    flex: 1;
    background: #0e1322;
    border: 1px solid #2a3142;
    border-radius: 4px;
    color: #e0e0e0;
    padding: 4px 8px;
    font-size: 11px;
    font-family: inherit;
    outline: none;
  }
  .__mdt-toolbar input:focus { border-color: #7ec8e3; }
  .__mdt-content {
    padding: 10px 12px;
    overflow-y: auto;
    flex: 1;
  }
  .__mdt-section { margin-bottom: 12px; }
  .__mdt-section-title {
    font-weight: 600;
    color: #7ec8e3;
    margin-bottom: 4px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .__mdt-stat-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .__mdt-stat {
    background: #16213e;
    padding: 6px 8px;
    border-radius: 6px;
    text-align: center;
  }
  .__mdt-stat-value {
    font-size: 18px;
    font-weight: 700;
    color: #7ec8e3;
  }
  .__mdt-stat-label {
    font-size: 9px;
    color: #888;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .__mdt-node {
    padding: 5px 8px;
    border-radius: 4px;
    margin-bottom: 2px;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .__mdt-node:hover { background: #16213e; border-color: #222c44; }
  .__mdt-node.expanded { background: #0f1628; border-color: #2a3142; }
  .__mdt-node-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .__mdt-node-left {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    flex: 1;
  }
  .__mdt-node-label {
    color: #ccc;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .__mdt-node-owner {
    color: #f0db4f;
    font-size: 10px;
    margin-left: 4px;
  }
  .__mdt-node-value {
    color: #7ec8e3;
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
  }
  .__mdt-meta {
    display: flex;
    gap: 10px;
    color: #666;
    font-size: 10px;
    margin-top: 3px;
  }
  .__mdt-dirty { color: #e74c3c; font-weight: 700; font-size: 10px; }
  .__mdt-node-detail {
    margin-top: 8px;
    padding: 8px;
    background: #0a0f1d;
    border-radius: 4px;
    font-size: 10px;
    color: #aaa;
    line-height: 1.5;
    border-left: 2px solid #7ec8e3;
  }
  .__mdt-detail-row {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 4px;
    white-space: pre-wrap;
  }
  .__mdt-detail-label {
    color: #7ec8e3;
    font-weight: 600;
    min-width: 72px;
  }
  .__mdt-chip {
    background: #16213e;
    border: 1px solid #2a3142;
    color: #ccc;
    padding: 1px 6px;
    border-radius: 3px;
    cursor: pointer;
    font-size: 10px;
  }
  .__mdt-chip:hover { border-color: #7ec8e3; color: #fff; }
  .__mdt-frames {
    margin: 0;
    padding: 0;
    max-height: 110px;
    overflow: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
  }
  .__mdt-frame {
    display: block;
    padding: 1px 0;
    color: #888;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .__mdt-frame[data-frame] {
    cursor: pointer;
    color: #9fbcd0;
    text-decoration: none;
  }
  .__mdt-frame[data-frame]:hover { color: #fff; text-decoration: underline; }
  .__mdt-badge {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 3px;
    font-size: 9px;
    font-weight: 600;
    margin-right: 2px;
  }
  .__mdt-badge-signal { background: #1a472a; color: #4ade80; }
  .__mdt-badge-computed { background: #1a3a4a; color: #38bdf8; }
  .__mdt-badge-effect { background: #3a2a1a; color: #fb923c; }
  .__mdt-badge-render { background: #3a1a3a; color: #c084fc; }
  .__mdt-tree-node {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 6px;
    cursor: pointer;
    border-radius: 3px;
    color: #ccc;
    font-size: 11px;
  }
  .__mdt-tree-node:hover { background: #16213e; }
  .__mdt-tree-name { color: #f0db4f; }
  .__mdt-tree-count {
    color: #666;
    font-size: 10px;
  }
  .__mdt-empty {
    color: #666;
    font-style: italic;
    padding: 8px 0;
  }
  .__mdt-resize {
    position: absolute;
    left: 0;
    top: 0;
    width: 10px;
    height: 10px;
    cursor: nwse-resize;
  }
  #__mikata-highlight {
    position: fixed;
    pointer-events: none;
    z-index: 1;
    background: rgba(126, 200, 227, 0.18);
    border: 2px solid #7ec8e3;
    border-radius: 2px;
    box-shadow: 0 0 0 9999px rgba(0,0,0,0);
    transition: all 80ms ease-out;
  }
  #__mikata-highlight-label {
    position: absolute;
    top: -22px;
    left: 0;
    background: #7ec8e3;
    color: #16213e;
    padding: 1px 6px;
    border-radius: 3px;
    font-size: 11px;
    font-weight: 700;
    font-family: 'SF Mono', 'Fira Code', monospace;
    white-space: nowrap;
  }
`;
