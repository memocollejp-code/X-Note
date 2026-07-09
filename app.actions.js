/* ---------- app.actions.js ---------- */
'use strict';
const Actions = {};

/* ===== [A:platform-switch] ここから ===== */
/* ホーム画面：X/noteタブの切り替え */
Actions['platform-switch'] = (el) => {
  _homePlatform = el.dataset.platform;
  router.refresh();
};
/* ===== [A:platform-switch] ここまで ===== */

/* ===== [A:next-record-day-change] ここから ===== */
/* ホーム画面：次の記録日（曜日）の設定変更 */
Actions['next-record-day-change'] = (el) => {
  state.set('nextRecordDay', el.value);
  router.refresh();
};
/* ===== [A:next-record-day-change] ここまで ===== */

/* ===== [A:post-add] ここから ===== */
/* 投稿入力画面：バリデーション後に投稿を保存してホームへ戻る */
Actions['post-add'] = (el) => {
  const form = document.getElementById('postInputForm');
  const platform = form.querySelector('[name="platform"]').value;
  const contentInput = form.querySelector('[name="content"]');
  const content = contentInput.value.trim();
  const errorEl = document.getElementById('contentError');

  const { valid, errors } = Validator.validate(content, [
    { check: Validator.isNotEmpty, message: '投稿内容を入力してください' }
  ]);
  if (!valid) {
    errorEl.textContent = errors[0];
    contentInput.classList.add('is-invalid');
    return;
  }
  errorEl.textContent = '';
  contentInput.classList.remove('is-invalid');

  const post = {
    id: crypto.randomUUID(),
    platform,
    content,
    createdAt: new Date().toISOString()
  };
  state.update({ posts: [...state.get('posts'), post] });
  AutoSave.clear('input-draft');
  Toast.success('投稿を保存しました');
  router.navigate('/');
};
/* ===== [A:post-add] ここまで ===== */

/* ===== [A:post-open] ここから ===== */
/* 投稿一覧画面：タップで反応記録の入力・編集・削除を行うモーダルを開く */
/* 修正: let（トップレベルスコープ）はwindowに紐付かず、
   HTML内のインラインoninputから参照できないため、window直下に変更 */
window._reactionDraft = {};

Actions['post-open'] = async (el) => {
  const postId = el.dataset.id;
  const post = state.get('posts').find((p) => p.id === postId);
  if (!post) return;
  const existing = state.get('reactions').find((r) => r.postId === postId);

  window._reactionDraft = {
    views: existing?.views ?? 0,
    likes: existing?.likes ?? 0,
    saves: existing?.saves ?? 0,
    clicks: existing?.clicks ?? 0,
    sales: existing?.sales ?? 0
  };

  const field = (key, label) => `
    <div class="form-group">
      <label class="form-label">${label}</label>
      <input type="number" min="0" inputmode="numeric" class="form-input" value="${window._reactionDraft[key]}"
        oninput="window._reactionDraft['${key}'] = Number(this.value) || 0">
    </div>
  `;

  const content = `
    <div class="sub">${esc(post.content.slice(0, 60))}</div>
    ${field('views', '表示回数')}
    ${field('likes', 'いいね数')}
    ${field('saves', '保存数')}
    ${field('clicks', 'クリック数')}
    ${field('sales', '購入数')}
  `;

  const result = await Modal.open({
    title: '反応記録',
    content,
    buttons: [
      { label: '削除', value: 'delete', variant: 'danger' },
      { label: 'キャンセル', value: 'cancel' },
      { label: '保存', value: 'save', variant: 'primary' }
    ]
  });

  if (result === 'save') {
    const reactions = state.get('reactions');
    if (existing) {
      state.update({
        reactions: reactions.map((r) => (r.id === existing.id ? { ...r, ...window._reactionDraft } : r))
      });
    } else {
      state.update({
        reactions: [
          ...reactions,
          {
            id: crypto.randomUUID(),
            postId,
            ...window._reactionDraft,
            createdAt: new Date().toISOString()
          }
        ]
      });
    }
    Toast.success('反応を記録しました');
    router.refresh();
  } else if (result === 'delete') {
    const ok = await Modal.confirm('この投稿と反応記録を削除しますか？', {
      title: '削除確認',
      okText: '削除',
      danger: true
    });
    if (!ok) return;
    state.update({
      posts: state.get('posts').filter((p) => p.id !== postId),
      reactions: state.get('reactions').filter((r) => r.postId !== postId)
    });
    Toast.success('投稿を削除しました');
    router.refresh();
  }
};
/* ===== [A:post-open] ここまで ===== */
