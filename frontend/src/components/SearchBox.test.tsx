import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SearchBox } from './SearchBox.tsx'
import { renderWithClient } from '../test/render.tsx'

describe('SearchBox', () => {
  it('suggests card names as the user types', async () => {
    renderWithClient(<SearchBox value="" onSelect={vi.fn()} />)

    await userEvent.type(screen.getByRole('combobox'), 'sol')

    expect(await screen.findByRole('option', { name: 'Sol Ring' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Solemn Simulacrum' })).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'true')
  })

  it('selects a suggestion with the keyboard', async () => {
    const onSelect = vi.fn()
    renderWithClient(<SearchBox value="" onSelect={onSelect} />)
    const input = screen.getByRole('combobox')

    await userEvent.type(input, 'sol')
    await screen.findByRole('option', { name: 'Sol Ring' })
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')

    expect(onSelect).toHaveBeenCalledWith('Solemn Simulacrum')
    expect(input).toHaveValue('Solemn Simulacrum')
  })

  it('exposes the highlighted option to assistive technology', async () => {
    renderWithClient(<SearchBox value="" onSelect={vi.fn()} />)
    const input = screen.getByRole('combobox')

    await userEvent.type(input, 'sol')
    await screen.findByRole('option', { name: 'Sol Ring' })
    await userEvent.keyboard('{ArrowDown}')

    const active = screen.getByRole('option', { name: 'Sol Ring' })
    expect(active).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', active.id)

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('selects a suggestion with the mouse', async () => {
    const onSelect = vi.fn()
    renderWithClient(<SearchBox value="" onSelect={onSelect} />)

    await userEvent.type(screen.getByRole('combobox'), 'sol')
    await userEvent.click(await screen.findByRole('option', { name: 'Sol Ring' }))

    expect(onSelect).toHaveBeenCalledWith('Sol Ring')
  })

  it('submits the typed text when no suggestion is highlighted', async () => {
    const onSelect = vi.fn()
    renderWithClient(<SearchBox value="" onSelect={onSelect} />)

    await userEvent.type(screen.getByRole('combobox'), 'sol rin{Enter}')

    expect(onSelect).toHaveBeenCalledWith('sol rin')
  })

  it('searches the typed text with the search button', async () => {
    const onSelect = vi.fn()
    renderWithClient(<SearchBox value="" onSelect={onSelect} />)

    await userEvent.type(screen.getByRole('combobox'), 'lightning bolt')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))

    expect(onSelect).toHaveBeenCalledWith('lightning bolt')
  })

  it('clears the field with the clear button and keeps focus on it', async () => {
    const onSelect = vi.fn()
    renderWithClient(<SearchBox value="" onSelect={onSelect} />)
    const input = screen.getByRole('combobox')
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()

    await userEvent.type(input, 'sol')
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('does not query for a single character', async () => {
    renderWithClient(<SearchBox value="" onSelect={vi.fn()} />)

    await userEvent.type(screen.getByRole('combobox'), 's')

    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})
