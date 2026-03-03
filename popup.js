let pendingItem = null;

document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

function initApp() {
    renderLists();
    renderWardrobe();
}

// 1. CLICK SAVE -> GRAB ALL DATA
document.getElementById('save-btn').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
            const images = Array.from(document.querySelectorAll('img'))
                .map(img => img.src)
                .filter(src => src.startsWith('http') && src.length < 500) // Filter out base64 junk
                .slice(0, 15); // Grab top 15 images
            return { title: document.title, images, url: window.location.href };
        }
    }, (results) => {
        pendingItem = results[0].result;
        showOverlay();
    });
});

// 2. SHOW OVERLAY (Image & List Selection)
function showOverlay() {
    const overlay = document.getElementById('overlay');
    const picker = document.getElementById('image-picker');
    overlay.style.display = 'block';
    
    // Render Images to pick
    picker.innerHTML = pendingItem.images.map(img => `
        <img src="${img}" class="pick-img">
    `).join('');
// Add click listeners to each newly created image
const imgs = picker.querySelectorAll('.pick-img');
imgs.forEach(img => {
    img.addEventListener('click', function() {
        // Remove 'selected' class from all other images
        imgs.forEach(i => i.classList.remove('selected'));
        // Add 'selected' to the one we clicked
        this.classList.add('selected');
        // Update the pending item with our choice
        pendingItem.selectedImg = this.src;
        console.log("Selected Image:", pendingItem.selectedImg);
    });
});
}

// Global function for click selection
window.selectImage = (el) => {
    document.querySelectorAll('.pick-img').forEach(img => img.classList.remove('selected'));
    el.classList.add('selected');
    pendingItem.selectedImg = el.src;
};

// 3. CONFIRM SAVE
document.getElementById('confirm-save').addEventListener('click', () => {
    if (!pendingItem.selectedImg) {
        showToast("Please select an image first!", "error");
        return;
    }

    const listName = document.getElementById('wishlist-select').value;
    
    chrome.storage.local.get(['wardrobe'], (data) => {
        const wardrobe = data.wardrobe || [];
        
        // Duplicate Check
        if (wardrobe.some(i => i.url === pendingItem.url && i.list === listName)) {
            showToast("Already in this list!", "error");
            return;
        }

        const finalItem = {
            title: pendingItem.title,
            img: pendingItem.selectedImg,
            url: pendingItem.url,
            list: listName,
            id: Date.now()
        };

        wardrobe.push(finalItem);
        chrome.storage.local.set({ wardrobe }, () => {
            document.getElementById('overlay').style.display = 'none';
            showToast("Added to " + listName, "success");
            renderWardrobe();
        });
    });
});

// 4. DELETE & MOVE LOGIC
window.deleteItem = (id) => {
    chrome.storage.local.get(['wardrobe'], (data) => {
        const filtered = data.wardrobe.filter(i => i.id !== id);
        chrome.storage.local.set({ wardrobe: filtered }, renderWardrobe);
    });
};

window.moveItem = (id) => {
    const newList = prompt("Enter wishlist name to move to:");
    if (!newList) return;

    chrome.storage.local.get(['wardrobe', 'wishlists'], (data) => {
        const wardrobe = data.wardrobe.map(i => {
            if (i.id === id) i.list = newList;
            return i;
        });
        
        // Ensure the new list exists in our metadata
        const lists = data.wishlists || ["General"];
        if (!lists.includes(newList)) lists.push(newList);

        chrome.storage.local.set({ wardrobe, wishlists: lists }, () => {
            renderLists();
            renderWardrobe();
        });
    });
};

// 5. RENDERING HELPERS
function renderLists() {
    chrome.storage.local.get(['wishlists'], (data) => {
        const lists = data.wishlists || ["General"];
        const select = document.getElementById('wishlist-select');
        const filter = document.getElementById('view-filter');
        
        const options = lists.map(l => `<option value="${l}">${l}</option>`).join('');
        select.innerHTML = options;
        filter.innerHTML = `<option value="all">All Lists</option>` + options;
    });
}

document.getElementById('add-list-btn').addEventListener('click', () => {
    const name = document.getElementById('new-list-input').value;
    if (!name) return;
    chrome.storage.local.get(['wishlists'], (data) => {
        const lists = data.wishlists || ["General"];
        if (!lists.includes(name)) {
            lists.push(name);
            chrome.storage.local.set({ wishlists: lists }, () => {
                document.getElementById('new-list-input').value = "";
                renderLists();
            });
        }
    });
});

function renderWardrobe() {
    const filter = document.getElementById('view-filter').value;
    chrome.storage.local.get(['wardrobe'], (data) => {
        const items = data.wardrobe || [];
        const container = document.getElementById('item-list');
        
        container.innerHTML = items
            .filter(i => filter === 'all' || i.list === filter)
            .map(i => `
                <div class="item-card">
                    <img src="${i.img}" style="width:100%; height:120px; object-fit:cover;">
                    <div class="item-actions">
                        <button class="action-btn" onclick="moveItem(${i.id})">Move List</button>
                        <button class="action-btn delete-btn" onclick="deleteItem(${i.id})">Delete</button>
                    </div>
                    <p style="font-size:10px; padding:5px; margin:0; background:white;">${i.list} - ${i.title.substring(0,15)}</p>
                </div>
            `).join('');
    });
}

document.getElementById('view-filter').addEventListener('change', renderWardrobe);
document.getElementById('cancel-save').addEventListener('click', () => document.getElementById('overlay').style.display = 'none');

function showToast(msg, type) {
    const t = document.getElementById('toast');
    t.innerText = msg;
    t.className = `show ${type}`;
    setTimeout(() => t.className = "", 2500);
}