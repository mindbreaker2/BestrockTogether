package com.example.bestrocktogether

import android.content.Context
import android.media.MediaPlayer
import android.os.Bundle
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.Toolbar
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import org.json.JSONObject
import org.json.JSONArray
import java.io.File
import java.net.Inet4Address
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

data class Server(val ip: String, val port: Int, val https: Boolean = false)
class ServersAdapter(
    private val servers: MutableList<Server>,
    private val onServerClick: (Server) -> Unit,
    private val onDeleteClick: (Server) -> Unit
) : RecyclerView.Adapter<ServersAdapter.ServerViewHolder>() {

    inner class ServerViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        val serverTextView: TextView = itemView.findViewById(R.id.serverTextView)
        val deleteButton: Button = itemView.findViewById(R.id.deleteButton)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ServerViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_server, parent, false)
        return ServerViewHolder(view)
    }

    override fun onBindViewHolder(holder: ServerViewHolder, position: Int) {
        val server = servers[position]
        holder.serverTextView.text = "${server.ip}:${server.port}"

        holder.itemView.setOnClickListener {
            onServerClick(server)
        }

        holder.deleteButton.setOnClickListener {
            val currentPosition = holder.adapterPosition
            if (currentPosition != RecyclerView.NO_POSITION) {
                servers.removeAt(currentPosition)
                onDeleteClick(server)
                notifyItemRemoved(currentPosition)
                notifyItemRangeChanged(currentPosition, servers.size)
            }
        }
    }

    override fun getItemCount(): Int = servers.size
}


fun loadServers(context: Context): MutableList<Server> {
    val file = File(context.filesDir, "servers.json")
    return if (file.exists()) {
        val json = file.readText()
        val type = object : TypeToken<MutableList<Server>>() {}.type
        Gson().fromJson(json, type) ?: mutableListOf()
    } else {
        mutableListOf()
    }
}

fun saveServers(context: Context, servers: List<Server>) {
    val file = File(context.filesDir, "servers.json")
    val json = Gson().toJson(servers)
    file.writeText(json)
}


class MainActivity : AppCompatActivity() {
    private lateinit var hostInput: EditText
    private lateinit var portInput: EditText
    private lateinit var httpsInput: CheckBox
    private lateinit var startButton: Button
    private lateinit var testButton: Button
    private lateinit var status: TextView
    private lateinit var sound: MediaPlayer
    private var multicastLock: WifiManager.MulticastLock? = null
    private val worker = Executors.newSingleThreadExecutor()
    private val generation = AtomicInteger()
    private val processLock = Any()
    private var engine: Process? = null
    private var running = false
    private var testing = false
    private data class WifiLan(val network: Network, val cidr: String)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        setSupportActionBar(findViewById<Toolbar>(R.id.my_toolbar))
        supportActionBar?.setDisplayShowTitleEnabled(false)
        hostInput = findViewById(R.id.ipEditText)
        portInput = findViewById(R.id.portEditText)
        httpsInput = findViewById(R.id.httpsCheckBox)
        startButton = findViewById(R.id.startButton)
        testButton = findViewById(R.id.testButton)
        status = findViewById(R.id.statusTextView)
        portInput.setText("19132")
        sound = MediaPlayer.create(this, R.raw.minecraft_click)
        findViewById<ImageButton>(R.id.help_button).setOnClickListener {
            GuideDialogFragment().show(supportFragmentManager, "guide")
        }
        val favorites = try { loadServers(this) } catch (_: Exception) { mutableListOf() }
        val adapter = ServersAdapter(favorites, { server ->
            hostInput.setText(server.ip)
            portInput.setText(server.port.toString())
            httpsInput.isChecked = server.https
        }, { saveServers(this, favorites) })
        findViewById<RecyclerView>(R.id.serversRecyclerView).apply {
            layoutManager = LinearLayoutManager(this@MainActivity)
            this.adapter = adapter
        }
        testButton.setOnClickListener {
            playSound()
            target()?.let { target -> launchEngine(target, true) }
        }
        startButton.setOnClickListener {
            playSound()
            if (running) { stopEngine(); return@setOnClickListener }
            target()?.let { target ->
                if (launchEngine(target, false) && !favorites.contains(target)) {
                    favorites.add(target)
                    saveServers(this, favorites)
                    adapter.notifyDataSetChanged()
                }
            }
        }
    }

    private fun playSound() { try { sound.start() } catch (_: Exception) {} }

    private fun target(): Server? {
        val host = hostInput.text.toString().trim()
        val port = portInput.text.toString().toIntOrNull()
        if (host.length !in 1..253 || !host.matches(Regex("[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?")) ||
            host.split('.').any { it.isEmpty() || it.length > 63 || it.startsWith('-') || it.endsWith('-') } ||
            port == null || port !in 1..65535) {
            status.setText(R.string.direct_invalid)
            return null
        }
        return Server(host, port, httpsInput.isChecked)
    }

    private fun wifiLan(): WifiLan? {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        for (network in cm.allNetworks) {
            val caps = cm.getNetworkCapabilities(network) ?: continue
            if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue
            val props = cm.getLinkProperties(network) ?: continue
            for (addr in props.linkAddresses) {
                val ip = addr.address
                if (ip is Inet4Address && ip.isSiteLocalAddress && addr.prefixLength in 8..32) {
                    return WifiLan(network, "${ip.hostAddress}/${addr.prefixLength}")
                }
            }
        }
        return null
    }

    private fun launchEngine(target: Server, check: Boolean): Boolean {
        if (running || testing) return false
        val lan = wifiLan() ?: run { status.setText(R.string.direct_wifi); return false }
        val exe = File(applicationInfo.nativeLibraryDir, "libbestrock_engine.so")
        if (!exe.isFile || !exe.canExecute()) { status.setText(R.string.direct_engine_missing); return false }
        val id = generation.incrementAndGet()
        running = !check
        testing = check
        startButton.setText(if (running) R.string.direct_stop else R.string.direct_start)
        startButton.isEnabled = !check
        testButton.isEnabled = false
        status.setText(R.string.direct_resolving)
        if (!check) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            try {
                multicastLock = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
                    .createMulticastLock("BestRockTransfer").also { it.setReferenceCounted(false); it.acquire() }
            } catch (_: Exception) { /* unicast discovery can still work */ }
        }
        worker.execute {
            var child: Process? = null
            var config: File? = null
            var exitCode = 1
            var lastError = ""
            try {
                // Android's DNS resolver works on the selected Wi-Fi network. The native engine
                // uses this IPv4 for its HTTPS/HTTP probe and retains the original host for TLS.
                val resolved = lan.network.getAllByName(target.ip).firstOrNull { it is Inet4Address }
                    ?: throw IllegalArgumentException("IPv4 introuvable / no IPv4 address")
                if (generation.get() != id) return@execute
                val cfg = File.createTempFile("bestrock-", ".json", cacheDir)
                config = cfg
                cfg.writeText(JSONObject().put("bind", ":7551").put("worlds", JSONArray().put(
                    JSONObject().put("host", target.ip).put("port", target.port).put("https", target.https)
                        .put("resolved_ipv4", resolved.hostAddress))) .toString())
                val args = mutableListOf(exe.absolutePath, "-config", cfg.absolutePath, "-android-local", lan.cidr)
                if (check) args.add("-check")
                synchronized(processLock) {
                    if (generation.get() != id) return@execute
                    child = ProcessBuilder(args).directory(cacheDir).redirectErrorStream(true).start()
                    engine = child
                }
                // Do not write to stdin. It remains open until Stop; the native engine exits if
                // the pipe closes (including app process death).
                child!!.inputStream.bufferedReader().useLines { lines ->
                    for (line in lines) {
                        val text = line.take(240)
                        if (text.contains("ERROR") || text.contains("WARN") || text.startsWith("FAIL")) lastError = text
                        runOnUiThread {
                            if (generation.get() != id) return@runOnUiThread
                            when {
                                text.contains("world announced") -> status.setText(R.string.direct_announced)
                                text.contains("console transferred") -> status.setText(R.string.direct_sent)
                                text.startsWith("OK") -> status.setText(R.string.direct_test_ok)
                                text.contains("unsupported server protocol") -> status.setText(R.string.direct_unsupported)
                                text.contains("server info unavailable") || text.contains("session ended") ->
                                    status.text = getString(R.string.direct_error, text)
                            }
                        }
                    }
                }
                exitCode = child!!.waitFor()
            } catch (e: Exception) { lastError = e.localizedMessage.orEmpty().take(240) }
            finally {
                synchronized(processLock) { if (engine === child) engine = null }
                try { child?.outputStream?.close() } catch (_: Exception) {}
                child?.destroy()
                config?.delete()
                runOnUiThread {
                    if (generation.get() == id) {
                        running = false; testing = false; resetControls()
                        if (check && exitCode == 0) status.setText(R.string.direct_test_ok)
                        else if (exitCode != 0) status.text = getString(R.string.direct_error, lastError.ifBlank { "code $exitCode" })
                        else status.setText(R.string.direct_stopped)
                    }
                }
            }
        }
        return true
    }

    private fun resetControls() {
        startButton.setText(R.string.direct_start)
        startButton.isEnabled = true
        testButton.isEnabled = true
        multicastLock?.let { if (it.isHeld) it.release() }
        multicastLock = null
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun stopEngine() {
        generation.incrementAndGet()
        synchronized(processLock) {
            try { engine?.outputStream?.close() } catch (_: Exception) {}
            engine?.destroy()
            engine = null
        }
        running = false; testing = false
        resetControls()
        status.setText(R.string.direct_stopped)
    }

    override fun onStop() {
        if (running || testing) stopEngine()
        super.onStop()
    }

    override fun onDestroy() {
        if (running || testing) stopEngine()
        worker.shutdownNow()
        sound.release()
        super.onDestroy()
    }
}
