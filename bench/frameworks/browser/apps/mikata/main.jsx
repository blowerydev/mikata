import { signal, createSelector } from '@mikata/reactivity';
import { render, each } from '@mikata/runtime';
import { buildData } from '../../shared/data.js';

// Labels are signals so "update" changes text in place; rows are keyed by
// reference (the default).
const makeRow = (id, text) => {
  const [label, setLabel] = signal(text);
  return { id, label, setLabel };
};

function Button(props) {
  return <button type="button" class="btn" id={props.id} onClick={props.onClick}>{props.text}</button>;
}

function App() {
  const [data, setData] = signal([]);
  const [selected, setSelected] = signal(null);
  const isSelected = createSelector(selected);

  const run = () => setData(buildData(1000, makeRow));
  const runLots = () => setData(buildData(10000, makeRow));
  const add = () => setData(data().concat(buildData(1000, makeRow)));
  const update = () => {
    const rows = data();
    for (let i = 0; i < rows.length; i += 10) rows[i].setLabel(rows[i].label() + ' !!!');
  };
  const clear = () => setData([]);
  const swapRows = () => {
    const rows = data().slice();
    if (rows.length > 998) {
      const tmp = rows[1];
      rows[1] = rows[998];
      rows[998] = tmp;
      setData(rows);
    }
  };
  const remove = (id) => {
    const rows = data().slice();
    rows.splice(rows.findIndex((row) => row.id === id), 1);
    setData(rows);
  };

  return (
    <div class="container">
      <div class="jumbotron">
        <h1>Mikata</h1>
        <Button id="run" text="Create 1,000 rows" onClick={run} />
        <Button id="runlots" text="Create 10,000 rows" onClick={runLots} />
        <Button id="add" text="Append 1,000 rows" onClick={add} />
        <Button id="update" text="Update every 10th row" onClick={update} />
        <Button id="clear" text="Clear" onClick={clear} />
        <Button id="swaprows" text="Swap Rows" onClick={swapRows} />
      </div>
      <table class="table table-hover table-striped test-data">
        <tbody>
          {each(data, (row) => (
            <tr class={isSelected(row.id) ? 'danger' : ''}>
              <td class="col-md-1">{row.id}</td>
              <td class="col-md-4"><a onClick={() => setSelected(row.id)}>{row.label()}</a></td>
              <td class="col-md-1"><a onClick={() => remove(row.id)}><span class="remove" aria-hidden="true"></span></a></td>
              <td class="col-md-6"></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

render(App, document.getElementById('main'));
