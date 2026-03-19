/**
 * 振り返り履歴のブラウザ永続化（localStorage）
 * 同一PC・同一ブラウザ内でリロードしても残ります。
 */

export const HISTORY_STORAGE_KEY = 'hanasu-diary-history-v1';

export function getDefaultSampleHistory() {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  return [
    {
      id: '1',
      date: yesterday.toLocaleDateString('ja-JP', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      }),
      short_summary: '穏やかに過ごしつつ、少し疲れが残る日',
      long_summary:
        '全体的に落ち着いたペースで過ごせましたが、夕方にかけて少し疲れを感じたようです。無理をせず、リラックスする時間を取れたのが良かったポイントです。',
      moods: ['穏やか', '少し疲れた'],
      keywords: ['お茶', '散歩', 'リラックス'],
      chat_log: [
        { role: 'ai', text: '今日の1日を一言でいうと、どんな日でしたか？' },
        { role: 'user', text: '今日は特に何もなくて、ふつうの日でした。' },
        {
          role: 'ai',
          text: '穏やかなふつうの1日だったんですね。その中で、少しだけ気分が変わった瞬間などはありましたか？',
        },
        {
          role: 'user',
          text: '夕方にお茶を飲んでるときはホッとしました。でもちょっと疲れも出てきました。',
        },
      ],
    },
  ];
}

/** @returns {unknown[] | null} null = まだ一度も保存したことがない */
export function loadHistoryFromStorage() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw === null) return null;
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return null;
    return data;
  } catch {
    return null;
  }
}

/** @param {unknown[]} records */
export function saveHistoryToStorage(records) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records));
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      console.error('hanasu-diary: 保存容量の上限に達しました', e);
      alert('ブラウザの保存容量がいっぱいです。古い記録を削除するか、ブラウザのデータを整理してください。');
    } else {
      console.error('hanasu-diary: 保存に失敗しました', e);
    }
  }
}

/** 開発・検証用: サンプルと保存データを消して初期状態に戻す */
export function clearHistoryStorage() {
  try {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
