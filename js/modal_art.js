(function () {

const Toast = window.App.Toast;

// ---- Unicode Art edit modal (rewrite a saved work's whole text) --------
window.App.ArtEditModal = class ArtEditModal {
  constructor(el, { art }) {
    this.el = el;
    this.art = art;
    this.textarea = el.querySelector('#art-edit-textarea');
    this.editingId = null;

    el.querySelector('#art-edit-close').addEventListener('click', () => this.close());
    el.querySelector('.modal-backdrop').addEventListener('click', () => this.close());
    el.querySelector('#art-edit-save').addEventListener('click', () => {
      const text = this.textarea.value;
      if (!text) { Toast.show('内容が空です'); return; }
      this.art.editText(this.editingId, text);
      this.close();
      Toast.show('作品を更新しました');
    });
    document.addEventListener('keydown', (e) => {
      if (!this.el.hidden && e.key === 'Escape') this.close();
    });
  }

  open(work) {
    this.editingId = work.id;
    this.textarea.value = work.text;
    this.el.hidden = false;
    this.textarea.focus();
  }

  close() {
    this.el.hidden = true;
    this.editingId = null;
  }
};

})();
