/* ---------- app.actions.js ---------- */
'use strict';
/* 修正: const（トップレベルスコープ）はwindowに紐付かず、
   HTML内のインラインonchange/onclick等から「Actions is not defined」となるため、
   window直下に明示的に公開し、ファイル間・インライン属性の双方から安全に参照できるようにする */
window.Actions = window.Actions || {};
const Actions = window.Actions;

/* ===== [A:validate-content] ここから ===== */
/* 修正: 新規投稿ではValidator.validateで空入力をブロックしていたが、
   投稿編集（post-open内の保存処理）では簡易チェックのみで空文字のまま保存できてしまっていた。
   新規・編集の両方から同じ判定ロジックを呼べるよう共通関数として切り出し、window直下に公開する。 */
function _validatePostContent(content) {
  return Validator.validate(content, [
    { check: Validator.isNotEmpty, message: '投稿内容を入力してください' }
  ]);
}
window._validatePostContent = _validatePostContent;
/* ===== [A:validate-content] ここまで ===== */

/* ===== [A:platform-switch] ここから ===== */
/* ホーム画面：X/noteタブの切り替え */
/* 修正: _homePlatformはapp.views.jsのトップレベルletのため、ここから直接代入すると
   （'use strict'下では未宣言変数への代入がReferenceErrorになる）クラッシュしていた。
   app.views.js側でwindow._homePlatformとして公開し、ここではwindow経由で更新する */
Actions['platform-switch'] = (el) => {
  window._homePlatform = el.dataset.platform;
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
  const postedAtInput = form.querySelector('[name="postedAt"]');
  const errorEl = document.getElementById('contentError');

  const { valid, errors } = window._validatePostContent(content);
  if (!valid) {
    errorEl.textContent = errors[0];
    contentInput.classList.add('is-invalid');
    return;
  }
  errorEl.textContent = '';
  contentInput.classList.remove('is-invalid');

  const now = new Date();
  /* 修正: new Date(postedAtInput.value) だと環境によってUTC解釈され9時間ズレる恐れがあるため、
     window._localDatetimeInputToISO でローカル時刻として明示的にパースしてからISO化する */
  const postedAtISO = window._localDatetimeInputToISO(
    postedAtInput ? postedAtInput.value : '',
    now.toISOString()
  );

  const post = {
    id: crypto.randomUUID(),
    platform,
    content,
    createdAt: now.toISOString(),
    postedAt: postedAtISO,
    postedAtHistory: [],
    updatedAt: now.toISOString()
  };
  state.update({ posts: [...state.get('posts'), post] });
  AutoSave.clear('input-draft');
  Toast.success('投稿を保存しました');
  router.navigate('/');
};
/* ===== [A:post-add] ここまで ===== */

/* ===== [A:post-open] ここから ===== */
/* 投稿一覧画面：タップで内容・投稿日時の編集＋反応記録の入力・削除を行うモーダルを開く */
/* 修正: let（トップレベルスコープ）はwindowに紐付かず、
   HTML内のインラインoninputから参照できないため、window直下に変更 */
window._reactionDraft = {};
window._postEditDraft = {};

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

  window._postEditDraft = {
    content: post.content,
    postedAt: post.postedAt || post.createdAt
  };

  const field = (key, label) => `
    <div class="form-group">
      <label class="form-label">${label}</label>
      <input type="number" min="0" inputmode="numeric" class="form-input" value="${window._reactionDraft[key]}"
        oninput="window._reactionDraft['${key}'] = Number(this.value) || 0">
    </div>
  `;

  const history = Array.isArray(post.postedAtHistory) ? post.postedAtHistory : [];
  const historyHtml = history.length
    ? `
      <div class="form-group">
        <label class="form-label">投稿日時の変更履歴</label>
        <div class="list">
          ${history
            .slice()
            .reverse()
            .map(
              (h) => `
                <div class="list-item">
                  <div class="list-item-body">
                    <div class="list-item-sub">変更前：${window.esc(DateUtil.format(h.postedAt, 'YYYY-MM-DD HH:mm'))}</div>
                    <div class="list-item-sub">変更日：${window.esc(DateUtil.format(h.changedAt, 'YYYY-MM-DD HH:mm'))}</div>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `
    : '';

  const content = `
    <div class="form-group">
      <label class="form-label">投稿内容</label>
      <textarea class="form-textarea" rows="4"
        oninput="window._postEditDraft.content = this.value">${window.esc(post.content)}</textarea>
    </div>
    <div class="form-group">
      <label class="form-label">投稿した日時</label>
      <input type="datetime-local" class="form-input"
        value="${window._toDatetimeLocalString(new Date(window._postEditDraft.postedAt))}"
        oninput="window._postEditDraft.postedAt = window._localDatetimeInputToISO(this.value, window._postEditDraft.postedAt)">
    </div>
    ${historyHtml}
    ${field('views', '表示回数')}
    ${field('likes', 'いいね数')}
    ${field('saves', '保存数')}
    ${field('clicks', 'クリック数')}
    ${field('sales', '購入数')}
  `;

  const result = await Modal.open({
    title: '投稿の編集・反応記録',
    content,
    buttons: [
      { label: '削除', value: 'delete', variant: 'danger' },
      { label: 'キャンセル', value: 'cancel' },
      { label: '保存', value: 'save', variant: 'primary' }
    ]
  });

  if (result === 'save') {
    const trimmedContent = (window._postEditDraft.content ?? '').trim();
    /* 修正: 従来は空文字チェックのみ（トリム後の真偽値判定）で、
       Validator側の判定ルールと乖離していた。新規作成時と全く同じ
       window._validatePostContent を通し、エラー内容もValidator準拠のメッセージに統一する */
    const { valid, errors } = window._validatePostContent(trimmedContent);
    if (!valid) {
      Toast.error(errors[0]);
      return;
    }

    const now = new Date().toISOString();
    const prevPostedAt = post.postedAt || post.createdAt;
    const newPostedAt = window._postEditDraft.postedAt || prevPostedAt;
    /* 修正: 文字列の単純比較（!==）だと秒・ミリ秒の差だけで「変更あり」と誤判定され、
       日時を変えていなくても履歴が積み上がっていた。分単位までが一致していれば
       「変更なし」とみなす _isSameMinute で判定する。
       ※ 誤って「変更なし」に倒れ過ぎないよう、判定対象は常に
         newPostedAt（今回保存する値）とprevPostedAt（直前の値）の2値のみに限定し、
         ロジックを複雑化させていない。ユーザーが1分単位でも日時を変えれば
         必ずfalseになり、履歴は正しく残る。 */
    const postedAtChanged = !window._isSameMinute(newPostedAt, prevPostedAt);

    /* 修正: state.update({ posts: ... }) と state.update({ reactions: ... }) を
       2回に分けて呼んでいたため、途中の再描画で古い状態が一瞬挟まる
       データ競合（先祖返り）や、無駄な再描画が発生していた。
       posts・reactions のどちらも「更新前のstate.get()の結果」を先に読み切ってから
       新しい配列を組み立てておき、最後に1回のstate.updateへまとめて渡すことで、
       ・posts更新の勢いでreactionsが消える（またはその逆）ような上書き消去を防ぎ
       （＝渡さなかったキーはstate.update内部でそのまま維持される既存の
         浅いマージ仕様に従い、両方のキーを同じオブジェクトに含めて明示的に渡す）、
       ・レンダリングも1回で完結させる。 */
    const updatedPosts = state.get('posts').map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        content: trimmedContent,
        postedAt: newPostedAt,
        postedAtHistory: postedAtChanged
          ? [...(p.postedAtHistory || []), { postedAt: prevPostedAt, changedAt: now }]
          : (p.postedAtHistory || []),
        updatedAt: now
      };
    });

    const currentReactions = state.get('reactions');
    const updatedReactions = existing
      ? currentReactions.map((r) => (r.id === existing.id ? { ...r, ...window._reactionDraft } : r))
      : [
          ...currentReactions,
          {
            id: crypto.randomUUID(),
            postId,
            ...window._reactionDraft,
            createdAt: now
          }
        ];

    state.update({ posts: updatedPosts, reactions: updatedReactions });

    Toast.success('投稿を更新しました');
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
