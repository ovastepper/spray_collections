import { useState } from 'react';
import { useCart } from '../context/CartContext';

const Login = () => {
  const { login } = useCart();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const handleLogin = async (event) => {
    event.preventDefault();
    const result = await login({ email, password });
    setMessage(result.message);
  };
  return (
    <form onSubmit={handleLogin}>
      <input type="email" aria-label="Email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      <input type="password" aria-label="Password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
      <button type="submit">Login</button>
      <p role="status">{message}</p>
    </form>
  );
};
export default Login;
