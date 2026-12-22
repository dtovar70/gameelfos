package com.archersofthedawnbridge.game

import android.app.Activity
import android.app.ActivityManager
import android.content.ClipData
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private var gameView: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        root = FrameLayout(this).apply {
            setBackgroundColor(getColor(R.color.game_background))
            setOnApplyWindowInsetsListener { view, insets ->
                val captionTop = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    insets.getInsets(WindowInsets.Type.captionBar()).top
                } else 0
                view.setPadding(0, captionTop, 0, 0)
                insets
            }
        }
        setContentView(root)
        enterFullScreen()
        val manager = getSystemService(ActivityManager::class.java)
        val memory = ActivityManager.MemoryInfo().also(manager::getMemoryInfo)
        val reduced = manager.isLowRamDevice || memory.totalMem in 1L..(4L * 1024 * 1024 * 1024)
        // The window has its initial insets after layout, before the first game page is loaded.
        root.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                root.viewTreeObserver.removeOnPreDrawListener(this)
                root.post { if (!isFinishing && !isDestroyed) startGame(reduced) }
                return true
            }
        })
    }

    private fun startGame(reduced: Boolean) {
        root.removeAllViews()
        try {
            val provider = WebView.getCurrentWebViewPackage()
            if (provider == null) {
                showStartupProblem("Android no tiene un WebView disponible. Activa o actualiza Android System WebView y vuelve a intentar.")
                return
            }
            Log.i(TAG, "Android ${Build.VERSION.SDK_INT}, WebView ${provider.packageName} ${provider.versionName}, reduced=$reduced")
            val assets = WebViewAssetLoader.Builder()
                .addPathHandler(GAME_PATH, WebViewAssetLoader.AssetsPathHandler(this))
                .build()
            val view = WebView(this)
            gameView = view
            view.setBackgroundColor(getColor(R.color.game_background))
            view.isVerticalScrollBarEnabled = false
            view.isHorizontalScrollBarEnabled = false
            view.overScrollMode = View.OVER_SCROLL_NEVER
            view.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
            }
            view.webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assets.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.toString() == "$GAME_ORIGIN${GAME_PATH}share-apk") {
                        if (view === gameView && request.isForMainFrame && request.hasGesture() && !request.isRedirect) {
                            shareGameApk()
                        }
                        return true
                    }
                    return request.url.scheme != "https" || request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN ||
                        request.url.path?.startsWith(GAME_PATH) != true
                }

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    if (gameView !== view) return true
                    Log.e(TAG, "WebView renderer stopped, crashed=${detail.didCrash()}, reduced=$reduced")
                    destroyGameView()
                    if (reduced) showStartupProblem("El motor gráfico se cerró. WebView ${provider.versionName}.")
                    else {
                        Toast.makeText(this@MainActivity, "Reiniciando con gráficos reducidos", Toast.LENGTH_SHORT).show()
                        root.post { if (!isFinishing && !isDestroyed) startGame(true) }
                    }
                    return true
                }
            }
            root.addView(view, FrameLayout.LayoutParams(-1, -1))
            val quality = if (reduced) "&quality=low" else ""
            view.loadUrl("$GAME_ORIGIN${GAME_PATH}index.html?render=mobile$quality&safeTop=${gameSafeTop()}&shareApk=1")
        } catch (error: RuntimeException) {
            Log.e(TAG, "Could not start Android WebView", error)
            destroyGameView()
            showStartupProblem("No pudo iniciar el motor de Android. Comprueba que Android System WebView esté actualizado.")
        }
    }

    private fun shareGameApk() {
        val apk = GameApkProvider.uriFor(packageName)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = GameApkProvider.MIME_TYPE
            putExtra(Intent.EXTRA_STREAM, apk)
            clipData = ClipData.newRawUri(GameApkProvider.FILE_NAME, apk)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(Intent.createChooser(send, null))
    }

    private fun gameSafeTop(): Float {
        val insets = root.rootWindowInsets ?: return 0f
        val cutoutTop = when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
                insets.getInsetsIgnoringVisibility(WindowInsets.Type.displayCutout()).top
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.P -> insets.displayCutout?.safeInsetTop ?: 0
            else -> 0
        }
        return (cutoutTop - root.paddingTop).coerceAtLeast(0) / resources.displayMetrics.density
    }

    private fun showStartupProblem(detail: String) {
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            val padding = (24 * resources.displayMetrics.density).toInt()
            setPadding(padding, padding, padding, padding)
            addView(TextView(this@MainActivity).apply {
                gravity = Gravity.CENTER
                textSize = 18f
                text = detail
            })
            addView(Button(this@MainActivity).apply {
                text = "Reintentar con gráficos reducidos"
                setOnClickListener { startGame(true) }
            })
        }
        root.addView(panel, FrameLayout.LayoutParams(-1, -1))
    }

    private fun destroyGameView() {
        val view = gameView ?: return
        gameView = null
        root.removeView(view)
        view.destroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterFullScreen()
    }

    override fun onPause() {
        gameView?.evaluateJavascript("window.game?.pause()", null)
        gameView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        enterFullScreen()
        gameView?.onResume()
        gameView?.evaluateJavascript("window.game?.resume()", null)
    }

    override fun onDestroy() {
        destroyGameView()
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun enterFullScreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsets.Type.systemBars())
            }
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        }
    }

    private companion object {
        const val TAG = "DawnBridge"
        const val GAME_PATH = "/game/"
        const val GAME_ORIGIN = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}"
    }
}
