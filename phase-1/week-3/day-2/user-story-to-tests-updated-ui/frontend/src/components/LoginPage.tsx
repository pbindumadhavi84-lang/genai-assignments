import { useState } from 'react'

const DEMO_USERNAME = 'admin'
const DEMO_PASSWORD = 'password123'

interface LoginPageProps {
  onLogin: () => void
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (username === DEMO_USERNAME && password === DEMO_PASSWORD) {
      onLogin()
      return
    }

    setError('Incorrect username or password. Please try again.')
  }

  return (
    <main className="login-page">
      <style>{`
        body {
          margin: 0;
        }

        .login-page,
        .login-page * {
          box-sizing: border-box;
        }

        .login-page {
          align-items: center;
          background:
            radial-gradient(900px 500px at 8% -8%, rgba(0,200,83,0.14), transparent 55%),
            radial-gradient(700px 400px at 100% 0%, rgba(0,200,83,0.08), transparent 50%),
            #f4f7f3;
          color: #1f2a24;
          display: flex;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
          justify-content: center;
          min-height: 100vh;
          padding: 24px;
        }

        .login-card {
          background: #ffffff;
          border: 1px solid #e3e8e0;
          border-radius: 16px;
          box-shadow: 0 16px 48px rgba(31, 42, 36, 0.1);
          max-width: 420px;
          padding: 40px;
          width: 100%;
        }

        .login-title {
          font-size: 28px;
          line-height: 1.25;
          margin-bottom: 8px;
        }

        .login-description {
          color: #6b7a72;
          margin-bottom: 28px;
        }

        .login-field {
          margin-bottom: 18px;
        }

        .login-field label {
          display: block;
          font-size: 14px;
          font-weight: 600;
          margin-bottom: 7px;
        }

        .login-field input {
          border: 1px solid #d5ddd6;
          border-radius: 8px;
          color: #1f2a24;
          font: inherit;
          padding: 12px 14px;
          width: 100%;
        }

        .login-field input:focus {
          border-color: #00c853;
          outline: 3px solid rgba(0, 200, 83, 0.16);
        }

        .login-error {
          background: #fff0ef;
          border: 1px solid #ffd1cc;
          border-radius: 8px;
          color: #a32116;
          font-size: 14px;
          margin-bottom: 18px;
          padding: 10px 12px;
        }

        .login-button {
          background: #00c853;
          border: 0;
          border-radius: 8px;
          color: #ffffff;
          cursor: pointer;
          font: inherit;
          font-weight: 700;
          padding: 13px 16px;
          width: 100%;
        }

        .login-button:hover {
          background: #009624;
        }

        .login-button:focus-visible {
          outline: 3px solid rgba(0, 150, 36, 0.35);
          outline-offset: 2px;
        }

        .login-hint {
          color: #6b7a72;
          font-size: 13px;
          margin-top: 20px;
          text-align: center;
        }

        @media (max-width: 480px) {
          .login-card {
            padding: 30px 24px;
          }
        }
      `}</style>

      <section className="login-card" aria-labelledby="login-title">
        <h1 className="login-title" id="login-title">Welcome back</h1>
        <p className="login-description">Sign in to continue to the test case generator.</p>

        <form onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="username">Username</label>
            <input
              autoComplete="username"
              id="username"
              onChange={event => {
                setUsername(event.target.value)
                setError(null)
              }}
              required
              type="text"
              value={username}
            />
          </div>

          <div className="login-field">
            <label htmlFor="password">Password</label>
            <input
              autoComplete="current-password"
              id="password"
              onChange={event => {
                setPassword(event.target.value)
                setError(null)
              }}
              required
              type="password"
              value={password}
            />
          </div>

          {error && <div className="login-error" role="alert">{error}</div>}

          <button className="login-button" type="submit">Login</button>
        </form>

        <p className="login-hint">Demo credentials: admin / password123</p>
      </section>
    </main>
  )
}
