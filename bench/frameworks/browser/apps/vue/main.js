import { createApp, ref, shallowRef, triggerRef } from 'vue';
import { render } from './App.template.html';
import { buildData } from '../../shared/data.js';

const makeRow = (id, label) => ({ id, label });

createApp({
  setup() {
    // Plain row objects in a shallow ref: mutations are published with
    // triggerRef, and v-memo keeps unchanged rows from re-rendering.
    const rows = shallowRef([]);
    const selected = ref(null);

    return {
      rows,
      selected,
      run: () => { rows.value = buildData(1000, makeRow); },
      runLots: () => { rows.value = buildData(10000, makeRow); },
      add: () => { rows.value = rows.value.concat(buildData(1000, makeRow)); },
      update: () => {
        const list = rows.value;
        for (let i = 0; i < list.length; i += 10) list[i].label += ' !!!';
        triggerRef(rows);
      },
      clear: () => { rows.value = []; },
      swapRows: () => {
        const list = rows.value;
        if (list.length > 998) {
          const tmp = list[1];
          list[1] = list[998];
          list[998] = tmp;
          triggerRef(rows);
        }
      },
      select: (id) => { selected.value = id; },
      remove: (id) => {
        const list = rows.value;
        list.splice(list.findIndex((row) => row.id === id), 1);
        triggerRef(rows);
      },
    };
  },
  render,
}).mount('#main');
