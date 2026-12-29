package com.example

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.util.Base64
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import okhttp3.Call
import okhttp3.Dns
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.Proxy
import java.net.UnknownHostException
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** User-operated image picker. This WebView has no application bridge,
 * no app asset loader, and no file/content access. Only selected image bytes
 * are passed to the trusted cover editor. */
internal class CoverImageBrowser(
    private val activity: Activity,
    query: String,
    private val result: (String?, String?) -> Unit
) {
    companion object {
        private const val MAX_BYTES = 18L * 1024L * 1024L
        private val safeName = Regex("^[a-f0-9]{32}\\.(jpg|png|webp|gif|avif)$")
        private fun cache(activity: Activity) = File(activity.cacheDir, "cover-search").apply { mkdirs() }
        fun read(activity: Activity, path: String): WebResourceResponse? {
            if (!safeName.matches(path)) return null
            val f = File(cache(activity), path)
            if (!f.isFile || f.length() <= 0 || f.length() > MAX_BYTES) return null
            val mime = when(f.extension) {
                "jpg" -> "image/jpeg"; "png" -> "image/png"; "webp" -> "image/webp"
                "gif" -> "image/gif"; "avif" -> "image/avif"; else -> return null
            }
            return WebResourceResponse(mime, null, 200, "OK",
                mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff"), f.inputStream())
        }
        fun release(activity: Activity, path: String) {
            if (safeName.matches(path)) File(cache(activity), path).delete()
        }
        private fun allowedWebUrl(raw: String): Boolean = CoverImagePolicy.imageUrl(raw) != null
    }

    private val main = Handler(Looper.getMainLooper())
    private val executor = Executors.newSingleThreadExecutor()
    private val client = OkHttpClient.Builder().proxy(Proxy.NO_PROXY)
        .dns(object : Dns {
            override fun lookup(hostname: String): List<java.net.InetAddress> =
                Dns.SYSTEM.lookup(hostname).filter(CoverImagePolicy::publicAddress).ifEmpty {
                    throw UnknownHostException("Only publicly accessible image hosts are supported")
                }
        })
        .followRedirects(false).followSslRedirects(false)
        .connectTimeout(12, TimeUnit.SECONDS).readTimeout(15, TimeUnit.SECONDS)
        .callTimeout(25, TimeUnit.SECONDS).build()
    @Volatile private var activeCall: Call? = null
    @Volatile private var closed = false
    private var delivering = false
    private var busy = false
    private var requestGeneration = 0
    private var pendingImage: File? = null
    private var preview: AlertDialog? = null
    private val dialog = Dialog(activity)
    private val root = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
    private val status = TextView(activity)
    private val browser = WebView(activity)
    private val search = EditText(activity)
    private val back = Button(activity)
    private val close = Button(activity)
    private val searchButton = Button(activity)
    private fun dp(v: Int) = (v * activity.resources.displayMetrics.density + .5f).toInt()

    init {
        // Temp files from previous sessions expire. Library images are stored
        // only after confirmation by the cover editor.
        cache(activity).listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 3600000L) it.delete() }
        build(query)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun build(query: String) {
        val header = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(8),dp(4),dp(8),dp(4))
        }
        back.text = "Back"; close.text = "Close"; searchButton.text = "Search"
        search.setSingleLine(true); search.setText(query); search.hint = "Search Google Images"
        search.imeOptions = EditorInfo.IME_ACTION_SEARCH
        header.addView(back)
        header.addView(TextView(activity).apply {
            text = "Google Images"; textSize = 17f; gravity = android.view.Gravity.CENTER
        }, LinearLayout.LayoutParams(0,ViewGroup.LayoutParams.MATCH_PARENT,1f))
        header.addView(close)
        root.addView(header)
        val searchRow=LinearLayout(activity).apply {
            orientation=LinearLayout.HORIZONTAL; setPadding(dp(12),0,dp(8),0)
        }
        searchRow.addView(search,LinearLayout.LayoutParams(0,ViewGroup.LayoutParams.WRAP_CONTENT,1f))
        searchRow.addView(searchButton)
        root.addView(searchRow)
        status.text = "Open an image, then press and hold it to choose a cover."
        status.setPadding(dp(12),dp(4),dp(12),dp(8))
        root.addView(status)
        root.addView(browser, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,0,1f))
        dialog.setContentView(root)
        dialog.setCanceledOnTouchOutside(false)
        dialog.setOnDismissListener {
            if (closed) return@setOnDismissListener
            closed = true
            requestGeneration++
            activeCall?.cancel()
            pendingImage?.delete(); pendingImage = null
            preview?.dismiss(); preview = null
            executor.shutdownNow()
            browser.stopLoading(); root.removeView(browser); browser.destroy()
            if (!delivering) result(null,null)
        }
        dialog.setOnKeyListener { _, key, event ->
            if (key == android.view.KeyEvent.KEYCODE_BACK && event.action == android.view.KeyEvent.ACTION_UP) {
                if (browser.canGoBack()) browser.goBack() else dialog.dismiss()
                true
            } else false
        }

        browser.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser, false)
        browser.webChromeClient = object : WebChromeClient() {}
        browser.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !allowedWebUrl(request.url.toString())
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                // In particular, never resolve appassets.androidplatform.net
                // using the trusted reader's local content handlers.
                val scheme = request.url.scheme
                if (scheme == "https" && !allowedWebUrl(request.url.toString()) ||
                    scheme == "http" || scheme == "file" || scheme == "content") {
                    return WebResourceResponse("text/plain","UTF-8",403,"Blocked",
                        emptyMap(),ByteArrayInputStream(ByteArray(0)))
                }
                return null
            }
            override fun onPageFinished(view: WebView, url: String?) {
                back.isEnabled = view.canGoBack()
                if (!busy) status.text = "Open a full-size image, then press and hold it."
            }
        }
        browser.setDownloadListener { _,_,_,_,_ ->
            status.text = "Open the image itself, then hold it to select it."
        }

        // Android supplies the selected element's image and link, rather
        // than scraping or injecting JavaScript into search results.
        browser.setOnLongClickListener {
            if (busy || closed) return@setOnLongClickListener true
            val hit = browser.hitTestResult ?: return@setOnLongClickListener true
            val isImage = hit.type == WebView.HitTestResult.IMAGE_TYPE ||
                hit.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE
            val original = CoverImagePolicy.googleOriginal(hit.extra)
            if (!isImage && original == null) {
                status.text = "Tap an image to open its larger preview, then press and hold it."
                return@setOnLongClickListener true
            }
            val generation = ++requestGeneration
            busy = true
            status.text = "Retrieving selected image…"
            var href: String? = null
            var src: String? = null
            var ref: String? = if (isImage) hit.extra else null
            var answered = 0
            var begun = false
            fun collect() {
                if (closed || generation != requestGeneration || begun) return
                begun = true
                val choices = (listOfNotNull(original) + CoverImagePolicy.candidates(href,src,ref)).distinct()
                if (choices.isEmpty()) {
                    busy = false; status.text = "Image unavailable. Open the original image and try again."; return
                }
                retrieve(choices, generation)
            }
            val callback = Handler(Looper.getMainLooper()) { m: Message ->
                if (generation == requestGeneration && !closed && !begun) {
                    if (m.what == 1) { href = m.data.getString("url"); src = m.data.getString("src") }
                    else ref = m.data.getString("url") ?: ref
                    answered++
                    if (answered >= 2) collect()
                }
                true
            }
            browser.requestFocusNodeHref(callback.obtainMessage(1))
            browser.requestImageRef(callback.obtainMessage(2))
            main.postDelayed({ collect() }, 450)
            true
        }
        fun runSearch() {
            if (busy || closed) return
            val q = search.text.toString().trim().take(300)
            if (q.isEmpty()) return
            val url = HttpUrl.Builder().scheme("https").host("www.google.com").addPathSegment("search")
                .addQueryParameter("tbm","isch").addQueryParameter("q",q).build()
            search.clearFocus()
            val imm = activity.getSystemService(android.content.Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
            imm.hideSoftInputFromWindow(search.windowToken,0)
            browser.loadUrl(url.toString())
        }
        searchButton.setOnClickListener { runSearch() }
        search.setOnEditorActionListener { _, action, _ -> if(action == EditorInfo.IME_ACTION_SEARCH){ runSearch(); true } else false }
        back.setOnClickListener { if (!busy && browser.canGoBack()) browser.goBack() }
        close.setOnClickListener { dialog.dismiss() }
        dialog.show()
        resize()
        dialog.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        root.isFocusableInTouchMode = true
        root.requestFocus()
        runSearch()
    }

    fun resize() {
        if (closed) return
        val metrics = activity.resources.displayMetrics
        dialog.window?.setLayout(
            minOf(metrics.widthPixels - dp(12),dp(900)).coerceAtLeast(dp(240)),
            (metrics.heightPixels * .88f).toInt().coerceAtLeast(dp(240))
        )
    }
    fun dismiss() { if (!closed) dialog.dismiss() }

    private data class Selected(val file: File, val width: Int, val height: Int)
    private fun copyLimited(input: InputStream, file: File) {
        file.outputStream().use { out ->
            val buffer = ByteArray(32*1024); var total = 0L
            while (true) {
                if (closed || Thread.currentThread().isInterrupted) throw IOException("Selection cancelled")
                val count = input.read(buffer); if (count < 0) break
                total += count; if (total > MAX_BYTES) throw IOException("Image exceeds 18 MB")
                out.write(buffer,0,count)
            }
        }
    }
    private fun download(raw: String, target: File) {
        if (raw.startsWith("data:image/",ignoreCase=true)) {
            val comma = raw.indexOf(',')
            require(comma in 1..100 && raw.substring(0,comma).endsWith(";base64",ignoreCase=true) &&
                raw.length.toLong() <= MAX_BYTES*4/3+200) { "Invalid image data" }
            val data = Base64.decode(raw.substring(comma+1),Base64.DEFAULT)
            require(data.size.toLong() <= MAX_BYTES)
            target.writeBytes(data); return
        }
        var url = CoverImagePolicy.imageUrl(raw) ?: throw IOException("Image requires a secure public URL")
        repeat(5) {
            if (closed) throw IOException("Selection cancelled")
            // Resolve and screen every destination, including redirects.
            val call = client.newCall(Request.Builder().url(url).header("Accept","image/*").build())
            activeCall = call
            call.execute().use { response ->
                if (response.isRedirect) {
                    val redirect = response.header("Location")?.let { url.resolve(it) }
                    url = CoverImagePolicy.imageUrl(redirect?.toString()) ?: throw IOException("Unsafe image redirect")
                } else {
                    if (!response.isSuccessful) throw IOException("Image source unavailable")
                    val body = response.body ?: throw IOException("Empty image")
                    if (body.contentLength() > MAX_BYTES) throw IOException("Image exceeds 18 MB")
                    body.byteStream().use { copyLimited(it,target) }
                    return
                }
            }
        }
        throw IOException("Too many image redirects")
    }
    private fun validate(file: File): Selected {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath,opts)
        val w = opts.outWidth; val h = opts.outHeight
        require(w > 0 && h > 0 && w.toLong()*h <= 60_000_000L) { "Invalid or oversized image" }
        val extension = when(opts.outMimeType) {
            "image/jpeg" -> "jpg"; "image/png" -> "png"; "image/webp" -> "webp"
            "image/gif" -> "gif"; "image/avif" -> "avif"; else -> error("Unsupported image format")
        }
        val dest = File(cache(activity),UUID.randomUUID().toString().replace("-","")+"."+extension)
        if (!file.renameTo(dest)) { file.copyTo(dest,true); file.delete() }
        return Selected(dest,w,h)
    }
    private fun retrieve(choices: List<String>, generation: Int) {
        executor.execute {
            var selected: Selected? = null
            // Prefer Google's direct original image URL. Fall back to the
            // touched image only if the source is unavailable.
            for (choice in choices.take(4)) {
                if (closed) break
                val temporary = File(cache(activity),UUID.randomUUID().toString()+".tmp")
                try {
                    download(choice,temporary)
                    val item = validate(temporary)
                    val best = selected
                    if (best == null || item.width.toLong()*item.height > best.width.toLong()*best.height) {
                        best?.file?.delete(); selected = item
                    } else item.file.delete()
                    if (selected!!.width >= 800 && selected!!.height >= 1000) break
                } catch (_: Exception) { temporary.delete() }
                finally { temporary.delete(); activeCall = null }
            }
            val chosen = selected
            main.post {
                if (closed || generation != requestGeneration) { chosen?.file?.delete(); return@post }
                busy = false
                if (chosen == null) {
                    status.text = "Image unavailable. Open the source image or try another result."
                } else confirm(chosen)
            }
        }
    }
    private fun confirm(selected: Selected) {
        pendingImage = selected.file
        val image = ImageView(activity).apply {
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.FIT_CENTER
            setBackgroundColor(Color.BLACK)
            contentDescription = "Selected cover"
        }
        // Decode only a screen-sized preview, keeping the full file intact.
        var sample=1
        while(maxOf(selected.width,selected.height)/sample>1400) sample*=2
        val bitmap=BitmapFactory.decodeFile(selected.file.absolutePath,BitmapFactory.Options().apply{inSampleSize=sample})
        if(bitmap==null) { selected.file.delete();pendingImage=null;status.text="Could not decode the image.";return }
        image.setImageBitmap(bitmap)
        val content = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12),dp(8),dp(12),0)
            addView(image,LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,dp(320)))
            addView(TextView(activity).apply {
                val warning=if(selected.width<600 || selected.height<900) "\nSmall image. For a sharper cover, open the original result." else ""
                text="${selected.width} × ${selected.height} pixels"+warning
                setPadding(0,dp(8),0,dp(8))
            })
        }
        var used=false
        preview=AlertDialog.Builder(activity).setTitle("Use as book cover?")
            .setView(content).setNegativeButton("Choose another",null)
            .setPositiveButton("Use cover") { _,_ ->
                used=true; delivering=true; pendingImage=null
                preview=null
                result(selected.file.name,null)
                dialog.dismiss()
            }.create().apply {
                setOnDismissListener {
                    if(!used) { selected.file.delete(); if(pendingImage==selected.file)pendingImage=null }
                    image.setImageDrawable(null);bitmap.recycle()
                    preview=null
                }
                show()
            }
    }
}
