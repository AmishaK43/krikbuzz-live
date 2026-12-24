import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface RecognitionResultEvent {
  results: ArrayLike<
    ArrayLike<{ transcript: string }>
  >;
}

interface RecognitionErrorEvent {
  error: string;
}

interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;

  onresult:
    | ((event: RecognitionResultEvent) => void)
    | null;

  onerror:
    | ((event: RecognitionErrorEvent) => void)
    | null;

  onend: (() => void) | null;

  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor =
  new () => BrowserRecognition;

type SpeechWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

interface Props {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}

export default function VoiceInput({
  onTranscript,
  disabled = false
}: Props) {

  const recognitionRef =
    useRef<BrowserRecognition | null>(null);

  const [listening, setListening] =
    useState(false);

  const [error, setError] =
    useState('');

  const speechWindow = window as SpeechWindow;

  const Recognition =
    speechWindow.SpeechRecognition ||
    speechWindow.webkitSpeechRecognition;

  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current;

      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;

        recognition.abort();
      }
    };
  }, []);

  function toggleListening() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    if (!Recognition || disabled) return;

    setError('');

    try {
      const recognition = new Recognition();

      recognition.lang = 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognitionRef.current = recognition;

      recognition.onresult = event => {
        const transcript =
          event.results[0]?.[0]?.transcript;

        if (transcript?.trim()) {
          onTranscript(transcript.trim());
        }
      };

      recognition.onerror = event => {
        setListening(false);

        if (event.error === 'not-allowed') {
          setError(
            'Microphone permission was denied.'
          );
        } else if (event.error === 'no-speech') {
          setError(
            'No speech detected. Please try again.'
          );
        } else if (event.error === 'audio-capture') {
          setError(
            'No microphone was available.'
          );
        } else {
          setError(
            'Voice recognition is unavailable right now.'
          );
        }
      };

      recognition.onend = () => {
        setListening(false);

        recognitionRef.current = null;
      };

      setListening(true);

      recognition.start();

    } catch {
      setListening(false);

      recognitionRef.current = null;

      setError(
        'Unable to start microphone.'
      );
    }
  }

  return (
    <div className="mt-3">

      <button
        type="button"
        onClick={toggleListening}
        disabled={!Recognition || (disabled && !listening)}
        aria-label={
          listening
            ? 'Stop voice recognition'
            : 'Start voice recognition'
        }
        aria-pressed={listening}
        className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold transition disabled:opacity-40 ${
          listening
            ? 'border-red-500/40 bg-red-500/10 text-red-400'
            : 'border-white/10 bg-background text-muted hover:border-accent hover:text-accent'
        }`}
      >
        {listening ? (
          <>
            <MicOff size={17} />
            <span className="live-pulse">
              Listening... tap to stop
            </span>
          </>
        ) : (
          <>
            <Mic size={17} />
            Ask using your voice
          </>
        )}
      </button>

      <div aria-live="polite">

        {!Recognition && (
          <p className="mt-2 text-xs text-muted">
            Voice recognition is unavailable in
            this browser. You can still type your
            question.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-2 text-xs text-red-400"
          >
            {error}
          </p>
        )}

      </div>

    </div>
  );
}