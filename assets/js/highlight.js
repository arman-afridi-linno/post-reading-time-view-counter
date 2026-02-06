document.addEventListener('DOMContentLoaded', () => {
    const content = document.querySelector('.entry-content');
    if (!content) return;

    const highlights        = prtvcPost?.highlights || [];
    let visibleLimit        = 30;
    let sidebar             = null;
    let commentListEl       = null;
    let toolbar             = null;
    let currentRange        = null;
    
    function initInterface() {
        if (highlights.length > 0) {
            createGlobalIcon();
            createSidebar();
            renderAllHighlights();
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
        document.querySelectorAll('.prtvc-highlight-active').forEach(el => el.classList.remove('prtvc-highlight-active'));
    }

    function renderComments() {
        if (!commentListEl) return;
        commentListEl.innerHTML = '';
        
        const visibleItems = highlights.slice(0, visibleLimit);
        
        visibleItems.forEach(hl => {
            const item = document.createElement('div');
            item.className = 'prtvc-comment-item';
            item.dataset.id = hl.id;
            item.innerHTML = `
                <div class="prtvc-comment-text">${esc(hl.comment || 'No comment')}</div>
                <div class="prtvc-comment-meta">
                    <span>${new Date(hl.created).toLocaleDateString()}</span>
                </div>
            `;
            item.addEventListener('click', () => {
                activateHighlight(hl.id);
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

    function renderAllHighlights() {
        highlights.forEach(hl => {
            if (document.querySelector(`.prtvc-highlight-underline[data-id="${hl.id}"]`)) return; 

            const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null, false);
            let currentIdx = 0;
            const nodesToWrap = [];

            while(walker.nextNode()) {
                const node = walker.currentNode;
                const nodeLen = node.nodeValue.length;
                const nodeStart = currentIdx;
                const nodeEnd   = currentIdx + nodeLen;

                if (Math.max(nodeStart, hl.start) < Math.min(nodeEnd, hl.end)) {
                    nodesToWrap.push({
                        node: node,
                        relStart: Math.max(0, hl.start - nodeStart),
                        relEnd: Math.min(nodeLen, hl.end - nodeStart)
                    });
                }

                currentIdx += nodeLen;
                if (currentIdx >= hl.end) break; 
            }

            nodesToWrap.forEach(item => {
                try {
                    const range = document.createRange();
                    range.setStart(item.node, item.relStart);
                    range.setEnd(item.node, item.relEnd);

                    const span = document.createElement('span');
                    span.className = 'prtvc-highlight-underline';
                    span.dataset.id = hl.id;
                    span.addEventListener('click', (e) => {
                        e.stopPropagation(); 
                        activateHighlight(hl.id);
                    });

                    range.surroundContents(span);
                } catch(e) {
                    console.warn(`Failed to wrap node for highlight ${hl.id}`, e);
                }
            });
        });
    }

    function activateHighlight(id) {

        if (!sidebar || !sidebar.classList.contains('open')) {
            if (!sidebar) createSidebar();
            sidebar.classList.add('open');
            renderComments(); 
        }

        document.querySelectorAll('.prtvc-highlight-active').forEach(el => el.classList.remove('prtvc-highlight-active'));
        
        const segments = document.querySelectorAll(`.prtvc-highlight-underline[data-id="${id}"]`);
        if (segments.length > 0) {
            segments.forEach(span => span.classList.add('prtvc-highlight-active'));
            
            segments[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        const targetComment = highlights.find(h => h.id === id);
        if (targetComment) {
             const idx = highlights.indexOf(targetComment);
             if (idx >= visibleLimit) {
                 visibleLimit = idx + 3;
                 renderComments();
             }
             
             setTimeout(() => {
                 const sidebarItem = sidebar.querySelector(`.prtvc-comment-item[data-id="${id}"]`);
                 if (sidebarItem) {
                     sidebarItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
                     sidebarItem.style.borderColor = '#ffc107'; 
                     setTimeout(() => sidebarItem.style.borderColor = '', 2000);
                 }
             }, 100);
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

                const newHl = res.data.highlight; 
                highlights.push(newHl);
                
                if (highlights.length === 1) initInterface();
                else renderAllHighlights();
                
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

    initInterface();
});