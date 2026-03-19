import React, { useState, useEffect, useRef } from 'react';
import {
  MessageCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  Send,
  Save,
  Sparkles,
  Tag,
  Smile,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  loadHistoryFromStorage,
  saveHistoryToStorage,
  getDefaultSampleHistory,
  clearHistoryStorage,
} from './historyStorage.js';

// --- API Constants & Helpers ---
// Google AI Studio（Gemini）の API キー: プロジェクト直下の .env に VITE_GEMINI_API_KEY= を設定（.env.example 参照）
const apiKey = import.meta.env.VITE_GEMINI_API_KEY ?? '';
/** 数日の検証向け: 安定版 Flash（プレビュー名は廃止されやすい）— 公式のモデル一覧で確認: https://ai.google.dev/gemini-api/docs/models */
const GEMINI_MODEL = 'gemini-2.5-flash';
const geminiGenerateUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** リトライ間隔（ミリ秒） */
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000];

async function fetchWithRetry(url, options, maxRetries = 5) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await delay(RETRY_DELAYS_MS[i] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1]);
    }
  }
}

/** Gemini generateContent のテキストを取り出す */
function getGeminiText(data) {
  const part = data?.candidates?.[0]?.content?.parts?.[0];
  return typeof part?.text === 'string' ? part.text : '';
}

const cleanJsonResponse = (text) => {
  if (!text || typeof text !== 'string') {
    throw new Error('Empty or invalid JSON text from API');
  }
  let cleaned = text.trim();
  if (cleaned.startsWith('```json')) cleaned = cleaned.replace(/^```json/, '');
  else if (cleaned.startsWith('```')) cleaned = cleaned.replace(/^```/, '');
  if (cleaned.endsWith('```')) cleaned = cleaned.substring(0, cleaned.length - 3);
  return JSON.parse(cleaned.trim());
};

// --- Gemini API Functions ---
const SYSTEM_INSTRUCTION_CHAT = `
あなたは、1日の振り返りを手伝うやさしい聞き役のAIです。
ユーザーが長文を書かなくても、その日の出来事や気持ちを言葉にできるよう支援してください。
以下のルールに必ず従ってください：
1. 1回の発言につき、質問は1つだけにしてください。
2. 短く、やさしく、親しみやすい言葉遣い（〜ですね、〜ですか？）をしてください。
3. まずユーザーの直前の回答を受け止め、共感を示してから、次の質問をしてください。
4. 説教、問題解決の提案、勝手な心理分析は絶対にしないでください。
5. 「今日の1日を一言でいうと？」「いちばん印象に残ったことは？」「そのときどんな気持ちでしたか？」「今日よかったことは？」「少し大変だったことは？」などの流れを意識して質問してください。
`;

const SYSTEM_INSTRUCTION_SUMMARY = `
あなたは1日の振り返りを整理するAIです。
これまでの会話ログをもとに、今日がどんな1日だったかを要約してください。
事実と気分を整理し、アドバイスや改善提案は入れないでください。
過剰なポジティブ変換はせず、ユーザーの言葉に寄り添った内容にしてください。
`;

async function generateChatReply(chatHistory) {
  if (!apiKey)
    return '（APIキーが設定されていないため、モックの返答です。少し印象に残ったことはありましたか？）';

  const url = `${geminiGenerateUrl}?key=${encodeURIComponent(apiKey)}`;
  const contents = chatHistory.map((msg) => ({
    role: msg.role === 'ai' ? 'model' : 'user',
    parts: [{ text: msg.text }],
  }));

  const payload = {
    contents,
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION_CHAT }] },
  };

  try {
    const data = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = getGeminiText(data);
    return text || 'すみません、うまく言葉がまとまりませんでした。';
  } catch (error) {
    console.error('API Error:', error);
    return '（通信エラーが発生しました。続けてお話しください）';
  }
}

async function generateSummary(chatHistory) {
  if (!apiKey) {
    await delay(1500);
    return {
      short_summary: 'モック：あわただしさの中にも、手応えがあった1日',
      long_summary:
        'モック：予定や作業に追われる場面がありつつも、やるべきことを進められた感覚が残る1日だったようです。忙しさはありましたが、その中で少し前向きな気持ちや達成感も感じられたようです。',
      moods: ['忙しい', '達成感'],
      keywords: ['仕事', '進行', '充実'],
    };
  }

  const url = `${geminiGenerateUrl}?key=${encodeURIComponent(apiKey)}`;
  const chatLogText = chatHistory.map((m) => `${m.role === 'ai' ? 'AI' : 'User'}: ${m.text}`).join('\n');

  const payload = {
    contents: [
      { role: 'user', parts: [{ text: `以下の会話から1日を要約してください。\n\n${chatLogText}` }] },
    ],
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION_SUMMARY }] },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          short_summary: { type: 'STRING', description: '今日のひとこと要約（20〜40文字程度）' },
          long_summary: { type: 'STRING', description: '今日のまとめ（2〜4文）' },
          moods: { type: 'ARRAY', items: { type: 'STRING' }, description: '気分を表す短い単語（2〜3個）' },
          keywords: { type: 'ARRAY', items: { type: 'STRING' }, description: '特徴的なキーワード（2〜4個）' },
        },
        required: ['short_summary', 'long_summary', 'moods', 'keywords'],
      },
    },
  };

  try {
    const data = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const jsonText = getGeminiText(data);
    return cleanJsonResponse(jsonText);
  } catch (error) {
    console.error('Summary API Error:', error);
    return null;
  }
}

// --- Main Application Component ---
export default function App() {
  const [view, setView] = useState('home');
  const [history, setHistory] = useState(() => {
    const saved = loadHistoryFromStorage();
    if (saved !== null) return saved;
    return getDefaultSampleHistory();
  });

  const [currentChat, setCurrentChat] = useState([]);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [turnCount, setTurnCount] = useState(0);
  const [currentSummary, setCurrentSummary] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [inputText, setInputText] = useState('');

  const chatEndRef = useRef(null);

  const MAX_TURNS = 4;

  useEffect(() => {
    saveHistoryToStorage(history);
  }, [history]);

  useEffect(() => {
    if (view === 'chat' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [currentChat, isAiTyping, view]);

  const startChat = () => {
    setCurrentChat([
      { role: 'ai', text: '今日もお疲れ様でした。今日の1日を一言でいうと、どんな日でしたか？' },
    ]);
    setTurnCount(0);
    setCurrentSummary(null);
    setInputText('');
    setView('chat');
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || isAiTyping) return;

    const userMsg = { role: 'user', text: inputText.trim() };
    const newChat = [...currentChat, userMsg];
    setCurrentChat(newChat);
    setInputText('');
    const nextTurn = turnCount + 1;
    setTurnCount(nextTurn);
    setIsAiTyping(true);

    if (nextTurn >= MAX_TURNS) {
      const finalAiMsg = {
        role: 'ai',
        text: 'たくさんお話ししてくれてありがとうございます。今日の振り返りをまとめますね...',
      };
      setCurrentChat([...newChat, finalAiMsg]);

      const summaryObj = await generateSummary(newChat);
      setIsAiTyping(false);

      if (summaryObj) {
        setCurrentSummary({ ...summaryObj, chat_log: newChat });
        setView('summary');
      } else {
        alert('要約の作成に失敗しました。もう一度お試しください。');
        setView('home');
      }
    } else {
      const replyText = await generateChatReply(newChat);
      setCurrentChat([...newChat, { role: 'ai', text: replyText }]);
      setIsAiTyping(false);
    }
  };

  const saveSummary = () => {
    const today = new Date().toLocaleDateString('ja-JP', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });
    const newRecord = {
      id: Date.now().toString(),
      date: today,
      ...currentSummary,
    };
    setHistory([newRecord, ...history]);
    setView('home');
  };

  const openDetail = (record) => {
    setSelectedRecord(record);
    setView('detail');
  };

  const deleteRecord = (id) => {
    if (!window.confirm('この記録を削除しますか？')) return;
    setHistory((prev) => prev.filter((r) => r.id !== id));
    setSelectedRecord(null);
    setView('home');
  };

  const clearAllSavedHistory = () => {
    if (!window.confirm('保存したすべての記録をこのブラウザから消します。よろしいですか？')) return;
    if (!window.confirm('本当に消去しますか？（元に戻せません）')) return;
    clearHistoryStorage();
    setHistory([]);
  };

  const Header = ({ title, showBack, onBack }) => (
    <header className="flex items-center justify-between p-4 bg-white/80 backdrop-blur-md sticky top-0 z-10 border-b border-emerald-100">
      <div className="flex items-center">
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            className="p-2 mr-2 text-emerald-700 hover:bg-emerald-50 rounded-full transition-colors"
          >
            <ChevronLeft size={24} />
          </button>
        )}
        <h1 className="text-xl font-bold text-emerald-800">{title}</h1>
      </div>
    </header>
  );

  const ChatBubble = ({ message }) => {
    const isAi = message.role === 'ai';
    return (
      <div className={`flex w-full mb-4 ${isAi ? 'justify-start' : 'justify-end'}`}>
        {isAi && (
          <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center mr-2 flex-shrink-0 mt-1">
            <Sparkles size={16} className="text-emerald-600" />
          </div>
        )}
        <div
          className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
            isAi
              ? 'bg-white text-gray-800 border border-emerald-50 rounded-tl-sm'
              : 'bg-emerald-500 text-white rounded-tr-sm'
          }`}
        >
          {message.text}
        </div>
      </div>
    );
  };

  const HomeView = () => (
    <div className="relative flex min-h-screen flex-col bg-gray-50 pb-24">
      <Header title="はなす日記" />

      <div className="px-4 mt-6">
        <p className="text-sm text-gray-500 mb-2 font-medium">
          {new Date().toLocaleDateString('ja-JP', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            weekday: 'short',
          })}
        </p>

        <button
          type="button"
          onClick={startChat}
          className="w-full bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white rounded-2xl p-6 flex flex-col items-center justify-center shadow-lg shadow-emerald-200 transition-transform transform active:scale-95"
        >
          <div className="bg-white/20 p-4 rounded-full mb-3">
            <MessageCircle size={32} />
          </div>
          <span className="text-lg font-bold">今日の振り返りを始める</span>
          <span className="text-emerald-100 text-sm mt-1">AIと会話して記録を残す</span>
        </button>
        <p className="mt-3 text-center text-xs text-gray-400">
          右下の＋からも、同じ会話で振り返りを始められます
        </p>

        <div className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-700">最近の記録</h2>
            <button type="button" className="text-emerald-600 text-sm font-medium flex items-center">
              <CalendarIcon size={16} className="mr-1" /> カレンダー
            </button>
          </div>

          <div className="space-y-3">
            {history.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-8">まだ記録がありません。</p>
            ) : (
              history.map((record) => (
                <div
                  key={record.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDetail(record)}
                  onKeyDown={(e) => e.key === 'Enter' && openDetail(record)}
                  className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 cursor-pointer hover:border-emerald-200 hover:shadow-md transition-all active:scale-[0.98]"
                >
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">
                      {record.date}
                    </span>
                    <div className="flex gap-1 items-center flex-wrap justify-end">
                      {record.entryType === 'manual' && (
                        <span className="text-[10px] text-gray-500 border border-gray-200 px-1.5 py-0.5 rounded">
                          手書き
                        </span>
                      )}
                      {(record.moods ?? []).slice(0, 2).map((mood, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full flex items-center"
                        >
                          <Smile size={10} className="mr-0.5" /> {mood}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="font-bold text-gray-800 text-sm leading-tight">{record.short_summary}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mt-8 px-4 pb-2 text-center">
          <button
            type="button"
            onClick={clearAllSavedHistory}
            className="text-xs text-gray-400 underline decoration-gray-300 hover:text-gray-600"
          >
            保存データをすべて消去
          </button>
          <p className="mt-1 text-[10px] text-gray-400">※このブラウザに保存されています</p>
        </div>
      </div>

      <button
        type="button"
        aria-label="会話で今日の振り返りを始める"
        title="会話で記録"
        onClick={startChat}
        className="absolute bottom-6 right-4 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md shadow-emerald-200/80 transition hover:bg-emerald-700 active:scale-95"
      >
        <Plus size={24} strokeWidth={2.25} />
      </button>
    </div>
  );

  const ChatView = () => (
    <div className="flex flex-col h-screen bg-[#F0FDF4]">
      <Header title="振り返り中..." showBack onBack={() => setView('home')} />

      <div className="flex-1 overflow-y-auto p-4 flex flex-col">
        <div className="text-center mb-6">
          <span className="text-xs font-medium text-emerald-600 bg-emerald-100 px-3 py-1 rounded-full">
            質問 {turnCount + 1} / {MAX_TURNS}
          </span>
        </div>

        {currentChat.map((msg, idx) => (
          <ChatBubble key={idx} message={msg} />
        ))}

        {isAiTyping && (
          <div className="flex w-full mb-4 justify-start">
            <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center mr-2 mt-1">
              <Sparkles size={16} className="text-emerald-600" />
            </div>
            <div className="bg-white border border-emerald-50 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm flex items-center space-x-1">
              <div className="w-2 h-2 bg-emerald-300 rounded-full animate-bounce" />
              <div
                className="w-2 h-2 bg-emerald-300 rounded-full animate-bounce"
                style={{ animationDelay: '0.2s' }}
              />
              <div
                className="w-2 h-2 bg-emerald-300 rounded-full animate-bounce"
                style={{ animationDelay: '0.4s' }}
              />
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <div className="p-4 bg-white border-t border-emerald-100">
        <div className="flex items-end gap-2 bg-gray-50 rounded-2xl p-2 border border-emerald-100 focus-within:border-emerald-400 focus-within:ring-1 focus-within:ring-emerald-400 transition-all">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="メッセージを入力..."
            className="flex-1 bg-transparent border-none focus:ring-0 resize-none max-h-32 min-h-[44px] py-2 px-2 text-sm text-gray-800"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
          />
          <button
            type="button"
            onClick={handleSendMessage}
            disabled={!inputText.trim() || isAiTyping}
            className={`p-3 rounded-xl flex-shrink-0 transition-colors ${
              inputText.trim() && !isAiTyping
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-200'
                : 'bg-gray-200 text-gray-400'
            }`}
          >
            <Send size={20} className={inputText.trim() && !isAiTyping ? 'ml-1' : ''} />
          </button>
        </div>
      </div>
    </div>
  );

  const SummaryView = () => (
    <div className="flex flex-col min-h-screen bg-emerald-50">
      <Header title="今日のまとめ" showBack onBack={() => setView('chat')} />

      <div className="flex-1 overflow-y-auto p-4">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-100 mb-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-emerald-300 to-teal-400" />

          <h2 className="text-xs font-bold text-gray-400 mb-1 flex items-center uppercase tracking-wider">
            <Sparkles size={12} className="mr-1 text-emerald-400" /> 今日のひとこと
          </h2>
          <p className="text-xl font-extrabold text-emerald-800 leading-snug mb-6">
            {currentSummary?.short_summary}
          </p>

          <h2 className="text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider">振り返り</h2>
          <p className="text-sm text-gray-700 leading-relaxed mb-6">{currentSummary?.long_summary}</p>

          <div className="mb-4">
            <h2 className="text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider flex items-center">
              <Smile size={12} className="mr-1" /> 気分
            </h2>
            <div className="flex flex-wrap gap-2">
              {(currentSummary?.moods ?? []).map((mood, idx) => (
                <span key={idx} className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold">
                  {mood}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider flex items-center">
              <Tag size={12} className="mr-1" /> キーワード
            </h2>
            <div className="flex flex-wrap gap-2">
              {(currentSummary?.keywords ?? []).map((kw, idx) => (
                <span key={idx} className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-xs font-medium">
                  # {kw}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-white border-t border-emerald-100 pb-8">
        <button
          type="button"
          onClick={saveSummary}
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl py-4 flex justify-center items-center shadow-lg shadow-emerald-200 transition-transform transform active:scale-95"
        >
          <Save size={20} className="mr-2" /> 記録を保存してホームへ
        </button>
      </div>
    </div>
  );

  const DetailView = () => (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Header title={selectedRecord?.date || '記録詳細'} showBack onBack={() => setView('home')} />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-24 space-y-6">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          {selectedRecord?.entryType === 'manual' && (
            <span className="inline-block text-[10px] text-gray-500 border border-gray-200 px-2 py-0.5 rounded mb-2">
              手書き
            </span>
          )}
          <p className="text-lg font-bold text-emerald-800 mb-3 leading-snug">{selectedRecord?.short_summary}</p>
          <p className="text-sm text-gray-600 leading-relaxed mb-4">{selectedRecord?.long_summary}</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {(selectedRecord?.moods ?? []).map((mood, idx) => (
              <span
                key={idx}
                className="bg-emerald-50 border border-emerald-100 text-emerald-700 px-2 py-1 rounded-md text-xs font-bold flex items-center"
              >
                <Smile size={12} className="mr-1" /> {mood}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(selectedRecord?.keywords ?? []).map((kw, idx) => (
              <span key={idx} className="text-gray-500 text-xs font-medium">
                #{kw}
              </span>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold text-gray-500 mb-3 flex items-center">
            <Clock size={16} className="mr-1" />
            {selectedRecord?.entryType === 'manual' ? 'メモ' : '会話の記録'}
          </h3>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-4">
            {(selectedRecord?.chat_log ?? []).map((msg, idx) => (
              <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <span className="text-[10px] text-gray-400 mb-1 ml-1 font-medium uppercase">
                  {msg.role === 'ai' ? 'AI' : selectedRecord?.entryType === 'manual' ? 'メモ' : 'You'}
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${
                    msg.role === 'ai'
                      ? 'bg-gray-100 text-gray-700 rounded-tl-sm'
                      : 'bg-emerald-100 text-emerald-800 rounded-tr-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200 bg-white p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        <button
          type="button"
          onClick={() => selectedRecord && deleteRecord(selectedRecord.id)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-medium text-red-700 transition hover:bg-red-100"
        >
          <Trash2 size={18} aria-hidden />
          この記録を削除
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-md mx-auto h-screen bg-white shadow-2xl relative overflow-hidden font-sans">
      {view === 'home' && <HomeView />}
      {view === 'chat' && <ChatView />}
      {view === 'summary' && <SummaryView />}
      {view === 'detail' && <DetailView />}
    </div>
  );
}
