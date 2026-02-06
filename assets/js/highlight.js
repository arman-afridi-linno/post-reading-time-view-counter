document.addEventListener('DOMContentLoaded', () => {
    console.log('DOMContentLoaded');
    const content = document.querySelector('.entry-content');
    if (!content) return;

    const highlights        = prtvcPost?.highlights || [];
    let visibleLimit        = 30;
    let sidebar             = null;
    let commentListEl       = null;
    let activeHighlightSpan = null;
    let toolbar             = null;
    let currentRange        = null;
    
    function initInterface() {
        if (highlights.length > 0) {
            createGlobalIcon();
            createSidebar();
        }
    }

    function createGlobalIcon() {
        const icon      = document.createElement('div');
        icon.className  = 'prtvc-global-icon';
        icon.innerHTML  = '💬';
        icon.title      = 'View Comments';
        icon.addEventListener('click', toggleSidebar);
        document.body.appendChild(icon);
    }

    function createSidebar() {
        sidebar             = document.createElement('div');
        sidebar.className   = 'prtvc-sidebar';
        sidebar.innerHTML   = `
            <div class="prtvc-sidebar-header">
                <h3>Comments (${highlights.length})</h3>
                <button class="prtvc-sidebar-close">×</button>
            </div>
            <div class="prtvc-comment-list"></div>
        `;
        document.body.appendChild(sidebar);
        commentListEl = sidebar.querySelector('.prtvc-comment-list');
        sidebar.querySelector('.prtvc-sidebar-close').addEventListener('click', closeSidebar);
        
        commentListEl.addEventListener('scroll', () => {
            if (commentListEl.scrollTop + commentListEl.clientHeight >= commentListEl.scrollHeight - 20) {
                if (visibleLimit < highlights.length) {
                    visibleLimit += 3;
                    renderComments();
                }
            }
        });
    }

    function toggleSidebar() {
        if (!sidebar) createSidebar();
        sidebar.classList.toggle('open');
        if (sidebar.classList.contains('open')) {
            renderComments();
        }
    }

    function closeSidebar() {
        if (sidebar) sidebar.classList.remove('open');
        removeActiveHighlight();
    }

    function renderComments() {
        if (!commentListEl) return;
        commentListEl.innerHTML = '';
        
        const visibleItems = highlights.slice(0, visibleLimit);
        
        visibleItems.forEach(hl => {
            const item = document.createElement('div');
            item.className = 'prtvc-comment-item';
            item.innerHTML = `
                <div class="prtvc-comment-text">${esc(hl.comment || 'No comment')}</div>
                <div class="prtvc-comment-meta">
                    <span>${new Date(hl.created).toLocaleDateString()}</span>
                </div>
            `;
            item.addEventListener('click', () => {
                highlightText(hl.start, hl.end);
            });
            commentListEl.appendChild(item);
        });

        if (visibleLimit < highlights.length) {
            const loading = document.createElement('div');
            loading.className = 'prtvc-loading';
            loading.innerText = 'Scroll for more...';
            commentListEl.appendChild(loading);
        }
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function removeActiveHighlight() {
        if (activeHighlightSpan) {
            const parent = activeHighlightSpan.parentNode;
            while (activeHighlightSpan.firstChild) {
                parent.insertBefore(activeHighlightSpan.firstChild, activeHighlightSpan);
            }
            parent.removeChild(activeHighlightSpan);
            activeHighlightSpan = null;
        }
    }

    function highlightText(start, end) {

        removeActiveHighlight();

        if (end <= start) return;
        
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null, false);
        let currentIdx = 0;
        let startNode = null, startOffset = 0;
        let endNode = null, endOffset = 0;
        let foundStart = false;

        while(walker.nextNode()) {

            const node = walker.currentNode;
            const len  = node.nodeValue.length;
            
            if (!foundStart && currentIdx + len > start) {
                startNode   = node;
                startOffset = start - currentIdx;
                foundStart  = true;
            }
            
            if (foundStart && currentIdx + len >= end) {
                endNode   = node;
                endOffset = end - currentIdx;
                break;
            }
            
            currentIdx += len;
        }

        if (startNode && endNode) {
            const range = document.createRange();
            try {
                range.setStart(startNode, startOffset);
                range.setEnd(endNode, endOffset);

                const span      = document.createElement('span');
                span.className  = 'prtvc-highlight-active';
                range.surroundContents(span);
                activeHighlightSpan = span;
                
                span.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch(e) {
                console.error('Failed to highlight range:', e);
            }
        }
    }

    content.addEventListener('mouseup', handleSelection);

    function handleSelection() {
        const sel = window.getSelection();
        if (sel.isCollapsed) {
            if (toolbar) toolbar.style.display = 'none';
            return;
        }

        const range = sel.getRangeAt(0);
        if (!content.contains(range.commonAncestorContainer)) return;

        const offsets = calculateOffsets(range);
        if (!offsets) return;

        currentRange = {
            range: range.cloneRange(), 
            start: offsets.start,
            end: offsets.end,
            text: sel.toString()
        };

        showToolbar(range);
    }

    function calculateOffsets(range) {
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null, false);
        let currentIdx = 0;
        let start = -1, end = -1;
        
        const startNode = range.startContainer;
        const endNode = range.endContainer;

        while(walker.nextNode()) {
            const node = walker.currentNode;
            if (node === startNode) {
                start = currentIdx + range.startOffset;
            }
            if (node === endNode) {
                end = currentIdx + range.endOffset;
            }
            currentIdx += node.nodeValue.length;
            if (start !== -1 && end !== -1) break;
        }

        return (start !== -1 && end !== -1) ? { start, end } : null;
    }

    function showToolbar(range) {
        if (!toolbar) {
            toolbar = document.createElement('div');
            toolbar.className = 'prtvc-highlight-toolbar';
            toolbar.innerHTML = `
                <button class="prtvc-highlight-btn">Comment</button>
                <div class="prtvc-comment-box" style="display:none">
                    <textarea placeholder="Type comment..."></textarea>
                    <button class="prtvc-submit-btn">Save</button>
                    <button class="prtvc-cancel-btn">Cancel</button>
                </div>
            `;
            document.body.appendChild(toolbar);
            
            const box = toolbar.querySelector('.prtvc-comment-box');
            toolbar.querySelector('.prtvc-highlight-btn').onclick = () => {
                toolbar.querySelector('.prtvc-highlight-btn').style.display = 'none';
                box.style.display = 'flex';
                box.querySelector('textarea').focus();
            };
            toolbar.querySelector('.prtvc-cancel-btn').onclick = () => {
                resetToolbar();
            };
            toolbar.querySelector('.prtvc-submit-btn').onclick = saveComment;
        }

        const rect = range.getBoundingClientRect();
        toolbar.style.display = 'block';
        toolbar.style.top = `${rect.bottom + window.scrollY + 10}px`;
        toolbar.style.left = `${rect.left + window.scrollX}px`;

        toolbar.querySelector('.prtvc-highlight-btn').style.display = 'block';
        toolbar.querySelector('.prtvc-comment-box').style.display = 'none';
        toolbar.querySelector('textarea').value = '';
    }

    function resetToolbar() {
        if(toolbar) toolbar.style.display = 'none';
        window.getSelection().removeAllRanges();
    }

    function saveComment() {
        const text = toolbar.querySelector('textarea').value;
        if (!text) return;

        const data = {
            action: 'prtvc_save_highlight',
            nonce: prtvcAjax.nonce,
            post_id: prtvcPost.id,
            start: currentRange.start,
            end: currentRange.end,
            text: currentRange.text,
            comment: text
        };

        fetch(prtvcAjax.ajaxurl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(data)
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) {

                highlights.push({
                    start: data.start,
                    end: data.end,
                    comment: data.comment,
                    created: new Date().toISOString()
                });
                
                if (highlights.length === 1) initInterface();
                if (sidebar && sidebar.classList.contains('open')) renderComments();
                
                resetToolbar();
            } else {
                alert('Error making comment');
            }
        });
    }

    document.addEventListener('click', (e) => {
        if (sidebar && sidebar.classList.contains('open') && 
            !sidebar.contains(e.target) && 
            !e.target.closest('.prtvc-global-icon')) {
            closeSidebar();
        }
    });

    // Init
    initInterface();
});