import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { Resource, returnTo, useAction, useResource, values } from '../ui.jsx';

export const loadAddresses = () => api('/addresses');

function AuthForm({ mode, destination }) {
  const { signIn, busy } = useStore();
  const navigate = useNavigate();
  const action = useAction();
  const signup = mode === 'signup';
  const title = signup ? 'Create an account' : 'Sign in';

  function submit(event) {
    const fields = values(event);
    action.run(async () => {
      await signIn(mode, fields);
      navigate(destination, { replace: true });
    });
  }

  return <form id={mode} className="panel stack" onSubmit={submit}>
    <h2>{title}</h2>
    {signup && <label>Name<input name="name" autoComplete="name" required maxLength={80} /></label>}
    <label>Email<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
    <label>Password<input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'}
      minLength={signup ? 8 : 1} maxLength={256} required /></label>
    <button disabled={busy || action.pending}>{signup ? 'Create account' : 'Sign in'}</button>
  </form>;
}

export function AddressForm({ onSave, label = 'New delivery address' }) {
  const action = useAction();
  function submit(event) {
    const form = event.currentTarget;
    const fields = values(event);
    action.run(async () => {
      const address = await api('/addresses', fields);
      form.reset();
      onSave(address);
    });
  }

  return <form className="stack" onSubmit={submit}>
    <label>{label}<textarea name="address" placeholder="Recipient, street, city, postal code and country"
      maxLength={480} required /></label>
    <button className="secondary" disabled={action.pending}>Save address</button>
  </form>;
}

function Profile({ user }) {
  const { signOut, busy } = useStore();
  const navigate = useNavigate();
  const action = useAction();
  const resource = useResource(loadAddresses);

  return <div className="twocol">
    <section className="panel">
      <h2>{user.name}</h2><p>{user.email}</p>
      <p><Link to="/orders.html">Order history</Link> · <Link to="/wishlist.html">Wishlist</Link>
        {user.role === 'admin' && <> · <Link to="/admin.html">Manage store</Link></>}</p>
      <button className="secondary" disabled={busy || action.pending} onClick={() => action.run(async () => {
        await signOut();
        navigate('/amazon.html');
      })}>Sign out</button>
    </section>
    <section className="panel">
      <h2>Delivery addresses</h2>
      <Resource resource={resource}>{addresses => addresses.length
        ? addresses.map(address => <p className="address" key={address.id}>{address.address}</p>)
        : <p>No saved addresses yet.</p>}</Resource>
      <AddressForm onSave={resource.reload} />
    </section>
  </div>;
}

export function Account() {
  const { user } = useStore();
  const [params] = useSearchParams();
  const destination = returnTo(params.get('next'));
  return <><h1>Your account</h1>{user ? <Profile key={user.id} user={user} /> :
    <div className="twocol"><AuthForm mode="login" destination={destination} /><AuthForm mode="signup" destination={destination} /></div>}
  </>;
}
