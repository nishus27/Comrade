import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.jsx';
import { ErrorBoundary } from '../src/errors/ErrorBoundary.jsx';
import { STORAGE_KEY } from '../src/state/preferences.js';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  document.documentElement.lang = 'en';
  delete document.documentElement.dataset.textScale;
  delete document.documentElement.dataset.contrast;
  delete document.documentElement.dataset.reduceMotion;
});

describe('Comrade screens', () => {
  it('starts on the welcome screen without opening the microphone or camera', () => {
    const getUserMedia = vi.fn();
    const mediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument();
    expect(screen.getByText(/voice-first assistant/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start setup' })).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: mediaDevices,
    });
  });

  it('opens every Phase 1 screen and states that voice is not implemented', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Set up Comrade' })).toBeInTheDocument();
    expect(screen.getByText(/It is not Start listening/i)).toBeInTheDocument();
    expect(screen.getByText(/does not start the camera/i)).toBeInTheDocument();
    expect(screen.getByText(/the assistant does not start/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continue to home' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Welcome' })).toBeInTheDocument();
    expect(screen.getByText('Hello! How can I help you?')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Assistant status' })).toBeInTheDocument();
    expect(screen.getByText('Idle')).toBeInTheDocument();
    expect(screen.getByText('Microphone off')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start listening' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Stop listening' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Stop speaking' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Repeat response' })).toBeDisabled();
    expect(screen.queryByText(/^Listening$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Waiting for Hey Comrade/)).not.toBeInTheDocument();
    expect(screen.getByText('Speech recognition runs locally on this device. Microphone audio is not uploaded.')).toBeInTheDocument();
    expect(screen.getByText('Recognition language')).toBeInTheDocument();
    expect(screen.getByText('Not loaded')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Camera' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Detected objects' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Object search' })).toBeInTheDocument();
    expect(screen.getByText('Search is not active. Not searching')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop search' })).toBeDisabled();
    expect(screen.getByText('Object detection is off because the camera is off.')).toBeInTheDocument();
    expect(screen.getByText('Camera off')).toBeInTheDocument();
    expect(screen.getByText(/No picture is being taken/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start camera' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Stop camera' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Switch camera' })).toBeDisabled();
    expect(document.querySelector('video')).toHaveAttribute('hidden');
    expect(screen.queryByText(/vosk-model-small-en-in/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Phase 1\./i)).not.toBeInTheDocument();
    expect(screen.getByText('Setup is complete. You can change choices in Settings.')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Open settings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Voice and Privacy' })).toBeInTheDocument();
    expect(screen.getByText(/Marathi has no verified browser model/i)).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Speech rate' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Inactivity reminder/i })).toBeChecked();
    expect(document.title).toBe('Settings — Comrade AI');
  });

  it('starts and stops the camera on Home and releases it when leaving', async () => {
    const track = {
      kind: 'video',
      label: 'laptop',
      stop: vi.fn(),
      getSettings: () => ({ deviceId: 'laptop', facingMode: 'user' }),
    };
    const audio = { kind: 'audio', stop: vi.fn() };
    const stream = {
      getTracks: () => [track, audio],
      getVideoTracks: () => [track],
      getAudioTracks: () => [audio],
    };
    const previous = navigator.mediaDevices;
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia,
        enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'laptop', label: 'Integrated Camera' }],
      },
    });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    await user.click(screen.getByRole('button', { name: 'Continue to home' }));
    expect(screen.getByText('Camera off')).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Start camera' }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Camera on')).toBeInTheDocument();
    expect(document.querySelector('video')).not.toHaveAttribute('hidden');
    expect(document.querySelector('video').srcObject).toBe(stream);
    expect(screen.getByText(/Integrated Camera/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stop camera' }));
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByText('Camera off')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start camera' }));
    await user.click(screen.getByRole('link', { name: 'Open settings' }));
    expect(track.stop).toHaveBeenCalledTimes(2);

    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: previous });
  });

  it('shows an accessible not-found screen for unknown addresses', () => {
    window.history.replaceState({}, '', '/missing');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByText(/not part of Comrade/i)).toBeInTheDocument();
  });

  it('moves focus to the new screen heading after navigation', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Set up Comrade' })).toHaveFocus();
  });
});

describe('language and preferences', () => {
  it('changes language, announces it, and keeps the choice after a new visit', async () => {
    const user = userEvent.setup();
    const firstVisit = render(<App />);

    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    await user.click(screen.getByRole('radio', { name: /हिंदी/ }));

    expect(document.documentElement.lang).toBe('hi-IN');
    expect(screen.getByRole('heading', { level: 1, name: 'Comrade सेट करें' })).toBeInTheDocument();
    expect(await screen.findByText('भाषा हिंदी पर सेट की गई।')).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"language":"hi-IN"');

    firstVisit.unmount();
    window.history.replaceState({}, '', '/onboarding');
    render(<App />);

    expect(document.documentElement.lang).toBe('hi-IN');
    expect(screen.getByRole('radio', { name: /^हिंदी/ })).toBeChecked();
  });

  it('opens home again after setup has been completed', async () => {
    const user = userEvent.setup();
    const view = render(<App />);

    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    await user.click(screen.getByRole('radio', { name: /मराठी/ }));
    await user.click(screen.getByRole('button', { name: 'होमवर जा' }));
    expect(screen.getByRole('heading', { level: 1, name: 'होम' })).toBeInTheDocument();

    view.unmount();
    window.history.replaceState({}, '', '/');
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'होम' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('mr-IN');
  });

  it('saves speech rate and text size, then restores them', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/settings');
    const view = render(<App />);

    fireEvent.change(screen.getByRole('slider', { name: 'Speech rate' }), {
      target: { value: '1.3' },
    });
    await user.click(screen.getByRole('radio', { name: /^Large$/ }));

    expect(document.documentElement.dataset.textScale).toBe('large');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).speechRate).toBe(1.3);

    view.unmount();
    window.history.replaceState({}, '', '/settings');
    render(<App />);

    expect(screen.getByRole('slider', { name: 'Speech rate' })).toHaveValue('1.3');
    expect(screen.getByRole('radio', { name: /^Large$/ })).toBeChecked();
    expect(document.documentElement.dataset.textScale).toBe('large');
  });

  it('resets setup without clearing the selected language', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    await user.click(screen.getByRole('radio', { name: /हिंदी/ }));
    await user.click(screen.getByRole('button', { name: 'होम पर जाएँ' }));
    await user.click(screen.getByRole('link', { name: 'सेटिंग्स खोलें' }));
    await user.click(screen.getByRole('button', { name: 'सेटअप रीसेट करें' }));

    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'सेटअप रीसेट करें' }));

    expect(screen.getByRole('heading', { level: 1, name: 'स्वागत है' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi-IN');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).onboardingComplete).toBe(false);
  });
});

describe('keyboard and accessible names', () => {
  it('puts the skip link first and activates setup from the keyboard', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();

    screen.getByRole('link', { name: 'Start setup' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 1, name: 'Set up Comrade' })).toBeInTheDocument();
  });

  it('gives every control an accessible name and keeps a single h1', () => {
    window.history.replaceState({}, '', '/settings');
    render(<App />);

    for (const role of ['button', 'link', 'radio', 'checkbox', 'slider']) {
      const elements = screen.getAllByRole(role);
      expect(elements.length).toBeGreaterThan(0);
      for (const element of elements) {
        expect(element).toHaveAccessibleName();
      }
    }

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
  });
});

describe('permissions', () => {
  it('asks for the microphone only after a button press and stops the track', async () => {
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop }],
    });
    const mediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('link', { name: 'Start setup' }));
    expect(getUserMedia).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Check microphone access' }));

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video: false });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Allowed')).toBeInTheDocument();
    expect(screen.getAllByText(/did not keep a recording/i).length).toBeGreaterThan(0);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: mediaDevices,
    });
  });

  it('explains a denied camera permission', async () => {
    const error = new Error('blocked');
    error.name = 'NotAllowedError';
    const getUserMedia = vi.fn().mockRejectedValue(error);
    const mediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/settings');
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Check camera access' }));

    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(await screen.findByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText(/browser blocked access/i)).toBeInTheDocument();

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: mediaDevices,
    });
  });

  it('does not start listening when microphone access is denied', async () => {
    const error = new Error('blocked');
    error.name = 'NotAllowedError';
    const getUserMedia = vi.fn().mockRejectedValue(error);
    class FakeAudioContext {
      constructor() {
        this.state = 'running';
        this.sampleRate = 16000;
        this.destination = {};
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
      createMediaStreamSource() {
        return { connect() {}, disconnect() {} };
      }
      createGain() {
        return { gain: { value: 0 }, connect() {}, disconnect() {} };
      }
      createScriptProcessor() {
        return { connect() {}, disconnect() {}, onaudioprocess: null };
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const mediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/home');
    render(<App />);

    expect(getUserMedia).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Start listening' }));

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(await screen.findAllByText(/microphone access was blocked/i)).not.toHaveLength(0);
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.queryByText(/^Listening$/)).not.toBeInTheDocument();
    expect(screen.getByText('Microphone unavailable')).toBeInTheDocument();

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: mediaDevices,
    });
  });
});

describe('error boundary', () => {
  it('shows a recoverable message when a screen crashes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <BrokenScreen />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/could not show this screen/i);
    expect(screen.getByRole('button', { name: 'Reload Comrade' })).toBeInTheDocument();
  });
});

function BrokenScreen() {
  throw new Error('Screen failed.');
}
