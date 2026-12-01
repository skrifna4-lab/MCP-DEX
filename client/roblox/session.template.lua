-- Cliente Roblox por sesión para Dex MCP. Generado por el servidor.
-- Ejecutar una vez en el cliente Roblox con un ejecutor que tenga request y loadstring.
local BASE_URL = __BRIDGE_URL__
local TOKEN = __BRIDGE_TOKEN__
local SESSION_ID = __SESSION_ID__

local sharedEnv = (getgenv and getgenv()) or _G
local previous = sharedEnv.DEX_MCP_STATE or sharedEnv.IY_DEX_MCP_STATE
if previous then
    if type(previous.stop) == "function" then previous.stop() else previous.running = false end
    if previous.monitor and type(previous.monitor.stop) == "function" then previous.monitor.stop() end
    if previous.gui then pcall(function() previous.gui:Destroy() end) end
end
local state = {running = false, connected = false, generation = 0, sessionId = SESSION_ID}
sharedEnv.IY_DEX_MCP_STATE = nil
sharedEnv.DEX_MCP_STATE = state

local HttpService = game:GetService("HttpService")
local requestFn = request or http_request or (syn and syn.request) or (http and http.request) or (fluxus and fluxus.request)
if type(requestFn) ~= "function" then
    state.running = false
    error("El ejecutor no ofrece request/http_request para conectar con el servidor MCP")
end

local function httpJson(method, path, body)
    local options = {
        Url = BASE_URL .. path,
        Method = method,
        Headers = { ["Authorization"] = "Bearer " .. TOKEN, ["Content-Type"] = "application/json" }
    }
    if body ~= nil then options.Body = HttpService:JSONEncode(body) end
    local response = requestFn(options)
    local status = response.StatusCode or response.Status or 0
    if status < 200 or status >= 300 then error("HTTP " .. tostring(status) .. ": " .. tostring(response.Body)) end
    if not response.Body or response.Body == "" then return {} end
    return HttpService:JSONDecode(response.Body)
end

local function setStatus(message)
    state.status = message
    if state.statusLabel then state.statusLabel.Text = "Dex MCP · " .. message end
    if state.connectButton then
        state.connectButton.Text = state.running and "Desconectar" or "Conectar"
    end
end

local function createConnectionPanel()
    local player = game:GetService("Players").LocalPlayer
    local parent = player and player:WaitForChild("PlayerGui", 5)
    if not parent then return end

    local gui = Instance.new("ScreenGui")
    gui.Name = "McpDexConnection"
    gui.ResetOnSpawn = false
    gui.Parent = parent
    state.gui = gui

    local frame = Instance.new("Frame")
    frame.Name = "Panel"
    frame.AnchorPoint = Vector2.new(1, 0)
    frame.Position = UDim2.new(1, -12, 0, 12)
    frame.Size = UDim2.fromOffset(180, 76)
    frame.BackgroundColor3 = Color3.fromRGB(22, 27, 35)
    frame.BorderSizePixel = 0
    frame.Parent = gui

    local label = Instance.new("TextLabel")
    label.Name = "Estado"
    label.Size = UDim2.new(1, -12, 0, 30)
    label.Position = UDim2.fromOffset(6, 4)
    label.BackgroundTransparency = 1
    label.TextColor3 = Color3.fromRGB(235, 240, 245)
    label.Font = Enum.Font.GothamMedium
    label.TextSize = 13
    label.TextXAlignment = Enum.TextXAlignment.Left
    label.Parent = frame
    state.statusLabel = label

    local button = Instance.new("TextButton")
    button.Name = "Conexion"
    button.Size = UDim2.new(1, -12, 0, 32)
    button.Position = UDim2.fromOffset(6, 38)
    button.BackgroundColor3 = Color3.fromRGB(48, 112, 190)
    button.TextColor3 = Color3.new(1, 1, 1)
    button.Font = Enum.Font.GothamBold
    button.TextSize = 13
    button.Parent = frame
    state.connectButton = button
    button.MouseButton1Click:Connect(function()
        if state.running then state.stop() else state.start() end
    end)
    local monitorLabel = Instance.new("TextLabel")
    monitorLabel.Name = "Supervision"
    monitorLabel.AnchorPoint = Vector2.new(1, 0)
    monitorLabel.Position = UDim2.new(1, -12, 0, 96)
    monitorLabel.Size = UDim2.fromOffset(210, 34)
    monitorLabel.BackgroundColor3 = Color3.fromRGB(45, 33, 47)
    monitorLabel.TextColor3 = Color3.new(1, 1, 1)
    monitorLabel.Font = Enum.Font.GothamBold
    monitorLabel.TextSize = 13
    monitorLabel.Visible = false
    monitorLabel.Parent = gui
    state.monitorLabel = monitorLabel
    setStatus("Preparando")
end

local panelOk, panelError = pcall(createConnectionPanel)
if not panelOk then warn("Dex MCP: no se pudo crear el panel: " .. tostring(panelError)) end

local refs = setmetatable({}, {__mode = "v"})
local nextRef = 0
local function reference(obj)
    nextRef += 1
    local id = "#" .. tostring(nextRef)
    refs[id] = obj
    return id
end

local function objectInfo(obj)
    local ok, path = pcall(function() return obj:GetFullName() end)
    return {id = reference(obj), name = obj.Name, className = obj.ClassName, path = ok and path or obj.Name}
end

local function serialize(value, depth, seen)
    depth = depth or 0
    seen = seen or {}
    local kind = typeof(value)
    if value == nil then return {type = "nil"} end
    if kind == "string" then return #value > 100000 and value:sub(1, 100000) or value end
    if kind == "number" then
        if value ~= value or value == math.huge or value == -math.huge then return tostring(value) end
        return value
    end
    if kind == "boolean" then return value end
    if kind == "Instance" then return objectInfo(value) end
    if kind == "Vector3" then return {type = kind, x = value.X, y = value.Y, z = value.Z} end
    if kind == "Vector2" then return {type = kind, x = value.X, y = value.Y} end
    if kind == "Color3" then return {type = kind, r = value.R, g = value.G, b = value.B} end
    if kind == "CFrame" then return {type = kind, components = {value:GetComponents()}} end
    if kind == "EnumItem" then return {type = kind, value = tostring(value)} end
    if kind == "table" then
        if seen[value] then return {type = "cycle"} end
        if depth >= 4 then return {type = "table", truncated = true} end
        seen[value] = true
        local out, count = {}, 0
        for key, item in pairs(value) do
            count += 1
            if count > 100 then out.__truncated = true break end
            out[tostring(key)] = serialize(item, depth + 1, seen)
        end
        seen[value] = nil
        return out
    end
    return {type = kind, value = tostring(value)}
end

local function fromJson(value)
    if type(value) ~= "table" or type(value.type) ~= "string" then return value end
    if value.type == "nil" then return nil end
    if value.type == "Vector3" then return Vector3.new(value.x, value.y, value.z) end
    if value.type == "Vector2" then return Vector2.new(value.x, value.y) end
    if value.type == "Color3" then return Color3.new(value.r, value.g, value.b) end
    if value.type == "CFrame" then return CFrame.new(unpack(value.components)) end
    if value.type == "UDim2" then return UDim2.new(value.xScale, value.xOffset, value.yScale, value.yOffset) end
    if value.type == "EnumItem" then
        local enumName, itemName = tostring(value.value):match("^Enum%.([^.]+)%.([^.]+)$")
        if enumName and Enum[enumName] then return Enum[enumName][itemName] end
        error("EnumItem no válido")
    end
    error("Tipo de valor no soportado: " .. tostring(value.type))
end

local function resolve(spec)
    spec = spec or "game"
    if type(spec) ~= "string" then error("La referencia debe ser texto") end
    if spec == "game" then return game end
    if spec == "workspace" or spec == "Workspace" then return workspace end
    if spec:sub(1, 1) == "#" then
        local obj = refs[spec]
        if not obj then error("Referencia caducada: " .. spec) end
        return obj
    end
    local path = spec:gsub("^game/", ""):gsub("^Game/", "")
    local current = game
    for segment in path:gmatch("[^/]+") do
        current = current:FindFirstChild(segment)
        if not current then error("No existe la ruta: " .. spec) end
    end
    return current
end

local function requireDex()
    local dex = sharedEnv.DEX_MCP_API
    if not dex or not dex.Apps or not dex.Apps.Explorer then error("Dex++ no está cargado; usa dex_load") end
    return dex.Apps.Explorer
end

local operations = {}
operations.status = function()
    local player = game:GetService("Players").LocalPlayer
    return {sessionId = SESSION_ID, placeId = game.PlaceId, jobId = game.JobId,
        username = player and player.Name or nil, userId = player and player.UserId or nil,
        dexReady = sharedEnv.DEX_MCP_API ~= nil}
end

local monitor = {phase = "idle", events = {}, generation = 0, targetName = nil}
state.monitor = monitor
local flags = {"Slowed", "Freeze", "ForceField", "NoBlock", "NoJump", "StopRunning",
    "ComboStun", "Ragdoll", "RagdollSim", "NoRotate", "RootAnchor", "CanWalk"}
local function monitorLabel(message)
    if state.monitorLabel then
        state.monitorLabel.Text = message
        state.monitorLabel.Visible = message ~= nil
    end
end
local function monitorEvent(who, key, value)
    if #monitor.events >= 1500 then monitor.truncated = true return end
    monitor.events[#monitor.events + 1] = {t = math.floor((os.clock() - monitor.startedAt) * 10 + 0.5) / 10,
        who = who, key = key, value = value}
end
local function flagValue(model, name)
    local attr = model:GetAttribute(name)
    if attr ~= nil then return serialize(attr) end
    local obj = model:FindFirstChild(name, true)
    if obj and obj:IsA("ValueBase") then return serialize(obj.Value) end
    return obj and true or "absent"
end
local function monitorModel(who, model, previous, positions)
    local current = {exists = model ~= nil}
    if model then
        local hum = model:FindFirstChildOfClass("Humanoid")
        local root = model:FindFirstChild("HumanoidRootPart")
        if hum then
            current.Health = math.floor(hum.Health * 10 + 0.5) / 10
            current.MaxHealth = hum.MaxHealth
            current.WalkSpeed = hum.WalkSpeed
            current.JumpPower = hum.JumpPower
            current.AutoRotate = hum.AutoRotate
            current.PlatformStand = hum.PlatformStand
            current.HumanoidState = hum:GetState().Name
        end
        if root then current.RootAnchored = root.Anchored end
        for _, name in ipairs(flags) do current[name] = flagValue(model, name) end
        if root and (not positions[who] or (root.Position - positions[who]).Magnitude >= 1) then
            local p = root.Position
            monitorEvent(who, "position", {x = math.floor(p.X * 10 + 0.5) / 10,
                y = math.floor(p.Y * 10 + 0.5) / 10, z = math.floor(p.Z * 10 + 0.5) / 10})
            positions[who] = p
        end
    end
    for key, value in pairs(current) do
        local id = who .. "." .. key
        if previous[id] ~= value then monitorEvent(who, key, value); previous[id] = value end
    end
end
function monitor.stop()
    monitor.generation += 1
    monitor.phase = "stopped"
    monitor.finishedAt = os.time()
    monitorLabel("Supervisión detenida")
end
operations.monitor_start = function(a)
    monitor.generation += 1
    local generation = monitor.generation
    monitor.phase = "countdown"
    monitor.events = {}
    monitor.truncated = false
    monitor.targetName = tostring(a.targetName or "Weakest Dummy")
    monitor.durationSeconds = math.clamp(tonumber(a.durationSeconds) or 30, 5, 120)
    monitor.countdownSeconds = math.clamp(tonumber(a.countdownSeconds) or 10, 0, 30)
    monitor.sampleMs = math.clamp(tonumber(a.sampleMs) or 200, 100, 1000)
    monitor.startedAt = nil
    monitor.finishedAt = nil
    local duration, countdown, sampleMs = monitor.durationSeconds, monitor.countdownSeconds, monitor.sampleMs
    task.spawn(function()
        for remaining = countdown, 1, -1 do
            if monitor.generation ~= generation then return end
            monitorLabel("Grabación en " .. remaining .. " s")
            task.wait(1)
        end
        if monitor.generation ~= generation then return end
        monitor.phase = "recording"
        monitor.startedAt = os.clock()
        local previous, positions = {}, {}
        local steps = math.ceil(duration * 1000 / sampleMs)
        for step = 1, steps do
            if monitor.generation ~= generation then return end
            local remaining = math.max(0, duration - (os.clock() - monitor.startedAt))
            if step == 1 or step % math.max(1, math.floor(1000 / sampleMs)) == 0 then
                monitorLabel("● Grabando estados: " .. math.ceil(remaining) .. " s")
            end
            local live = workspace:FindFirstChild("Live")
            monitorModel("player", game:GetService("Players").LocalPlayer.Character, previous, positions)
            monitorModel("dummy", live and live:FindFirstChild(monitor.targetName), previous, positions)
            task.wait(sampleMs / 1000)
        end
        if monitor.generation ~= generation then return end
        monitor.phase = "done"
        monitor.finishedAt = os.time()
        monitorLabel("✓ Grabación lista: " .. #monitor.events .. " eventos")
    end)
    return {phase = monitor.phase, targetName = monitor.targetName,
        countdownSeconds = countdown, durationSeconds = duration, sampleMs = sampleMs}
end
operations.monitor_status = function()
    return {phase = monitor.phase, targetName = monitor.targetName,
        countdownSeconds = monitor.countdownSeconds, durationSeconds = monitor.durationSeconds,
        eventCount = #monitor.events, truncated = monitor.truncated,
        startedAt = monitor.startedAt, finishedAt = monitor.finishedAt}
end
operations.monitor_read = function(a)
    local offset = math.max(0, math.floor(tonumber(a.offset) or 0))
    local limit = math.clamp(math.floor(tonumber(a.limit) or 100), 1, 200)
    local events = {}
    for index = offset + 1, math.min(#monitor.events, offset + limit) do
        events[#events + 1] = monitor.events[index]
    end
    return {phase = monitor.phase, total = #monitor.events, offset = offset,
        events = events, truncated = monitor.truncated}
end
operations.monitor_stop = function()
    monitor.stop()
    return operations.monitor_status()
end
operations.execute_luau = function(a)
    local chunk, compileError = loadstring(a.code)
    if not chunk then error("Error de compilación: " .. tostring(compileError)) end
    local returns = table.pack(pcall(chunk))
    if not returns[1] then error(tostring(returns[2])) end
    local out = {}
    for index = 2, math.min(returns.n, 11) do out[#out + 1] = serialize(returns[index]) end
    return {values = out, count = returns.n - 1}
end
operations.search_instances = function(a)
    local root = resolve(a.root)
    local query = string.lower(tostring(a.query or ""))
    local class = tostring(a.className or "")
    local maxResults = math.clamp(tonumber(a.limit) or 50, 1, 200)
    local maxScan = math.clamp(tonumber(a.maxScan) or 20000, 1, 100000)
    local results, scanned = {}, 0
    local queue = root:GetChildren()
    local head = 1
    while head <= #queue do
        local obj = queue[head]
        head += 1
        scanned += 1
        if scanned > maxScan then break end
        if (query == "" or string.find(string.lower(obj.Name), query, 1, true))
            and (class == "" or obj:IsA(class)) then
            results[#results + 1] = objectInfo(obj)
            if #results >= maxResults then break end
        end
        for _, child in ipairs(obj:GetChildren()) do queue[#queue + 1] = child end
    end
    return {results = results, scanned = scanned, limit = maxResults}
end
operations.list_children = function(a)
    local obj = resolve(a.ref)
    local children = obj:GetChildren()
    local offset = math.max(0, tonumber(a.offset) or 0)
    local limit = math.clamp(tonumber(a.limit) or 50, 1, 200)
    local out = {}
    for index = offset + 1, math.min(#children, offset + limit) do out[#out + 1] = objectInfo(children[index]) end
    return {parent = objectInfo(obj), total = #children, offset = offset, children = out}
end
operations.inspect_instance = function(a)
    local obj = resolve(a.ref)
    local info = objectInfo(obj)
    info.parent = obj.Parent and objectInfo(obj.Parent) or nil
    info.childCount = #obj:GetChildren()
    local ok, attributes = pcall(function() return obj:GetAttributes() end)
    info.attributes = ok and serialize(attributes) or {}
    local names = a.properties or {"Archivable", "Position", "Size", "CFrame", "Enabled", "Value", "Text", "Transparency"}
    info.properties = {}
    for _, name in ipairs(names) do
        local success, value = pcall(function() return obj[name] end)
        if success then info.properties[name] = serialize(value) end
    end
    return info
end
operations.get_property = function(a)
    local obj = resolve(a.ref)
    return {instance = objectInfo(obj), property = a.property, value = serialize(obj[a.property])}
end
operations.set_property = function(a)
    local obj = resolve(a.ref)
    obj[a.property] = fromJson(a.value)
    return {instance = objectInfo(obj), property = a.property, value = serialize(obj[a.property])}
end
operations.set_attribute = function(a)
    local obj = resolve(a.ref)
    obj:SetAttribute(a.name, fromJson(a.value))
    return {instance = objectInfo(obj), name = a.name, value = serialize(obj:GetAttribute(a.name))}
end
operations.dex_load = function()
    local existing = sharedEnv.DEX_MCP_API
    if existing then
        if type(existing.SetMainGuiOpen) == "function" then existing.SetMainGuiOpen(true) end
        return {loaded = true, alreadyLoaded = true, open = existing.MainGuiOpen == true}
    end
    sharedEnv.DEX_MCP_MODULE_FETCH = function(name)
        if not string.match(name, "^[A-Za-z]+$") then error("Nombre de módulo inválido") end
        if state.monitorLabel then monitorLabel("Dex++: cargando " .. name) end
        local response = httpJson("GET", "/bridge/" .. SESSION_ID .. "/dex-module/" .. name)
        if type(response.source) ~= "string" then error("Falta el módulo Dex++ " .. name) end
        return response.source
    end
    if state.monitorLabel then monitorLabel("Dex++: cargando núcleo") end
    local source = httpJson("GET", "/bridge/" .. SESSION_ID .. "/dex-source").source
    if type(source) ~= "string" then error("El servidor no devolvió el código Dex++") end
    task.wait()
    local chunk, compileError = loadstring(source)
    if not chunk then error("Dex++ no compiló: " .. tostring(compileError)) end
    task.wait()
    chunk()
    if state.monitorLabel then monitorLabel("Dex++ cargado") end
    local dex = sharedEnv.DEX_MCP_API
    if dex and type(dex.SetMainGuiOpen) == "function" then dex.SetMainGuiOpen(true) end
    return {loaded = dex ~= nil, open = dex and dex.MainGuiOpen == true or false}
end
operations.dex_selection = function()
    local explorer = requireDex()
    local out = {}
    for _, node in ipairs(explorer.Selection.List) do
        if node.Obj then out[#out + 1] = objectInfo(node.Obj) end
    end
    return {selection = out}
end
operations.dex_view = function(a)
    local explorer = requireDex()
    local obj = resolve(a.ref)
    explorer.ViewObj(obj)
    return {viewed = objectInfo(obj)}
end
operations.dex_search = function(a)
    local explorer = requireDex()
    explorer.DoSearch(a.query)
    return {query = a.query, applied = true}
end
operations.decompile_script = function(a)
    local obj = resolve(a.ref)
    if type(decompile) ~= "function" then error("Este ejecutor no tiene decompile; carga Dex++ para activar su fallback") end
    local source = decompile(obj)
    return {instance = objectInfo(obj), source = serialize(source)}
end

local function work(item)
    local result
    local ok, err = pcall(function()
        local operation = operations[item.op]
        if not operation then error("Operación desconocida: " .. tostring(item.op)) end
        result = operation(item.args or {})
    end)
    local report = {id = item.id, ok = ok, result = ok and result or nil, error = not ok and tostring(err) or nil}
    local sent, sendError = pcall(httpJson, "POST", "/bridge/" .. SESSION_ID .. "/result", report)
    if not sent then warn("Dex MCP: no se pudo enviar resultado: " .. tostring(sendError)) end
end

local function connectionLoop(generation)
    local lastHello = -math.huge
    local retryDelay = 1
    local finalStatus = "Desconectado"
    while state.running and state.generation == generation do
        if os.clock() - lastHello > 15 then
            local helloOk, helloError = pcall(httpJson, "POST", "/bridge/" .. SESSION_ID .. "/hello", operations.status())
            if helloOk then
                lastHello = os.clock()
            else
                state.connected = false
                local err = tostring(helloError)
                if err:find("HTTP 403", 1, true) or err:find("HTTP 401", 1, true) or err:find("HTTP 410", 1, true) then
                    warn("Dex MCP: sesión o identidad rechazada: " .. err)
                    finalStatus = "Acceso rechazado"
                    break
                end
                setStatus("Reintentando")
                task.wait(retryDelay)
                retryDelay = math.min(15, retryDelay * 2)
                continue
            end
        end
        local pollOk, item = pcall(httpJson, "GET", "/bridge/" .. SESSION_ID .. "/next")
        if not state.running or state.generation ~= generation then break end
        if pollOk then
            retryDelay = 1
            state.connected = true
            setStatus("Conectado")
            if item and item.id then task.spawn(work, item) end
            task.wait(0.05)
        else
            local err = tostring(item)
            state.connected = false
            if err:find("HTTP 401", 1, true) or err:find("HTTP 410", 1, true) then
                warn("Dex MCP: sesión cerrada o credencial inválida: " .. SESSION_ID)
                finalStatus = "Sesión inválida"
                break
            end
            setStatus("Reintentando")
            warn("Dex MCP: reintentando conexión en " .. tostring(retryDelay) .. " s: " .. err)
            task.wait(retryDelay)
            retryDelay = math.min(15, retryDelay * 2)
        end
    end
    if state.generation == generation then
        state.running = false
        state.connected = false
        setStatus(finalStatus)
    end
end

function state.start()
    if state.running then return end
    state.generation += 1
    state.running = true
    state.connected = false
    setStatus("Conectando")
    task.spawn(connectionLoop, state.generation)
end

function state.stop()
    state.running = false
    state.connected = false
    state.generation += 1
    setStatus("Desconectado")
end

state.start()
