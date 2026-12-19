import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from './LoginPage'

describe('LoginPage', () => {
  it('só permite entrar: não oferece cadastro de conta', () => {
    const { container } = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )
    expect(screen.getByRole('button', { name: /entrar/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /cadastr|criar/i })).toBeNull()
    expect(container.querySelector('a[href="/register"]')).toBeNull()
  })
})
