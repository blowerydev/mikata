import { memo, useReducer } from 'react';
import { createRoot } from 'react-dom/client';
import { buildData } from '../../shared/data.js';

const makeRow = (id, label) => ({ id, label });

function reducer(state, action) {
  const { data, selected } = state;
  switch (action.type) {
    case 'RUN': return { data: buildData(1000, makeRow), selected: 0 };
    case 'RUN_LOTS': return { data: buildData(10000, makeRow), selected: 0 };
    case 'ADD': return { data: data.concat(buildData(1000, makeRow)), selected };
    case 'UPDATE': {
      const next = data.slice();
      for (let i = 0; i < next.length; i += 10) next[i] = { ...next[i], label: next[i].label + ' !!!' };
      return { data: next, selected };
    }
    case 'CLEAR': return { data: [], selected: 0 };
    case 'SWAP_ROWS': {
      if (data.length <= 998) return state;
      const next = data.slice();
      const tmp = next[1];
      next[1] = next[998];
      next[998] = tmp;
      return { data: next, selected };
    }
    case 'REMOVE': {
      const next = data.slice();
      next.splice(next.findIndex((row) => row.id === action.id), 1);
      return { data: next, selected };
    }
    case 'SELECT': return { data, selected: action.id };
    default: return state;
  }
}

const Row = memo(({ selected, item, dispatch }) => (
  <tr className={selected ? 'danger' : ''}>
    <td className="col-md-1">{item.id}</td>
    <td className="col-md-4"><a onClick={() => dispatch({ type: 'SELECT', id: item.id })}>{item.label}</a></td>
    <td className="col-md-1"><a onClick={() => dispatch({ type: 'REMOVE', id: item.id })}><span className="remove" aria-hidden="true"></span></a></td>
    <td className="col-md-6"></td>
  </tr>
), (prev, next) => prev.selected === next.selected && prev.item === next.item);

const Button = ({ id, text, onClick }) => (
  <button type="button" className="btn" id={id} onClick={onClick}>{text}</button>
);

function App() {
  const [{ data, selected }, dispatch] = useReducer(reducer, { data: [], selected: 0 });
  return (
    <div className="container">
      <div className="jumbotron">
        <h1>React</h1>
        <Button id="run" text="Create 1,000 rows" onClick={() => dispatch({ type: 'RUN' })} />
        <Button id="runlots" text="Create 10,000 rows" onClick={() => dispatch({ type: 'RUN_LOTS' })} />
        <Button id="add" text="Append 1,000 rows" onClick={() => dispatch({ type: 'ADD' })} />
        <Button id="update" text="Update every 10th row" onClick={() => dispatch({ type: 'UPDATE' })} />
        <Button id="clear" text="Clear" onClick={() => dispatch({ type: 'CLEAR' })} />
        <Button id="swaprows" text="Swap Rows" onClick={() => dispatch({ type: 'SWAP_ROWS' })} />
      </div>
      <table className="table table-hover table-striped test-data">
        <tbody>
          {data.map((item) => (
            <Row key={item.id} item={item} selected={selected === item.id} dispatch={dispatch} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

createRoot(document.getElementById('main')).render(<App />);
