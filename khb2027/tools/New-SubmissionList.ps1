# Requires Windows PowerShell 5.1 or PowerShell 7. No Python/Word installation needed for DOCX generation.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$DataPath,
    [Parameter(Mandatory = $true)][string]$TemplatePath,
    [Parameter(Mandatory = $true)][string]$OutputPath
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
$xmlSpace = 'http://www.w3.org/XML/1998/namespace'

function Read-ZipXml($Archive, [string]$Name) {
    $entry = $Archive.GetEntry($Name)
    if (!$entry) { throw "Missing DOCX part: $Name" }
    $reader = [IO.StreamReader]::new($entry.Open(), [Text.Encoding]::UTF8)
    try {
        $xml = [Xml.XmlDocument]::new()
        $xml.PreserveWhitespace = $true
        $xml.LoadXml($reader.ReadToEnd())
        return ,$xml
    } finally { $reader.Dispose() }
}

function Write-ZipXml($Archive, [string]$Name, $Xml) {
    $old = $Archive.GetEntry($Name)
    if ($old) { $old.Delete() }
    $entry = $Archive.CreateEntry($Name)
    $settings = [Xml.XmlWriterSettings]::new()
    $settings.Encoding = [Text.UTF8Encoding]::new($false)
    $writer = [Xml.XmlWriter]::Create($entry.Open(), $settings)
    try { $Xml.Save($writer) } finally { $writer.Dispose() }
}

function New-NamespaceManager($Xml) {
    $manager = [Xml.XmlNamespaceManager]::new($Xml.NameTable)
    $manager.AddNamespace('w', $w)
    $manager.AddNamespace('w14', 'http://schemas.microsoft.com/office/word/2010/wordml')
    return ,$manager
}

function Get-Text($Node) {
    return (($Node.SelectNodes('.//w:t', $ns) | ForEach-Object { $_.InnerText }) -join '')
}

# Replace only text nodes; retain the template's paragraph and individual run formatting.
function Replace-Text($Node, [string]$Old, [string]$New) {
    $nodes = @($Node.SelectNodes('.//w:t', $ns))
    $text = Get-Text $Node
    $start = $text.IndexOf($Old, [StringComparison]::Ordinal)
    if ($start -lt 0) { throw "Template text missing: $Old" }
    $end = $start + $Old.Length
    $offset = 0
    $inserted = $false
    foreach ($t in $nodes) {
        $value = $t.InnerText
        $next = $offset + $value.Length
        if ($next -gt $start -and $offset -lt $end) {
            $prefix = if ($offset -lt $start) { $value.Substring(0, $start - $offset) } else { '' }
            $suffix = if ($next -gt $end) { $value.Substring($end - $offset) } else { '' }
            $replacement = if (!$inserted) { $New } else { '' }
            $t.InnerText = $prefix + $replacement + $suffix
            [void]$t.SetAttribute('space', $xmlSpace, 'preserve')
            $inserted = $true
        }
        $offset = $next
    }
}

function Set-CellText($Cell, [string]$Text) {
    $paragraphs = $Cell.SelectNodes('w:p', $ns)
    if ($paragraphs.Count -ne 1) { throw 'Expected one paragraph per template data cell.' }
    $p = $paragraphs[0]
    $run = $p.SelectSingleNode('w:r', $ns)
    $r = $p.OwnerDocument.CreateElement('w', 'r', $w)
    $rPr = if ($run) { $run.SelectSingleNode('w:rPr', $ns) } else { $p.SelectSingleNode('w:pPr/w:rPr', $ns) }
    if ($rPr) { [void]$r.AppendChild($rPr.CloneNode($true)) }
    foreach ($child in @($p.ChildNodes)) {
        if ($child.LocalName -ne 'pPr') { [void]$p.RemoveChild($child) }
    }
    $t = $p.OwnerDocument.CreateElement('w', 't', $w)
    [void]$t.SetAttribute('space', $xmlSpace, 'preserve')
    $t.InnerText = $Text
    [void]$r.AppendChild($t)
    [void]$p.AppendChild($r)
}

$dataFile = (Resolve-Path -LiteralPath $DataPath).Path
$templateFile = (Resolve-Path -LiteralPath $TemplatePath).Path
$outputFile = [IO.Path]::GetFullPath($OutputPath)
if ([IO.Path]::GetExtension($outputFile) -ne '.docx') { throw 'OutputPath must end with .docx.' }
if ($outputFile -eq $templateFile) { throw 'Output must differ from the retained template.' }
if (Test-Path -LiteralPath $outputFile) { throw "Output already exists. Choose a new filename: $outputFile" }
$data = Get-Content -Raw -Encoding UTF8 -LiteralPath $dataFile | ConvertFrom-Json
if ($data.schema -ne 'khb2027-submission-list-v1' -or @($data.rounds).Count -ne 5 -or $data.teamCount -lt 1) {
    throw 'Invalid submission-list JSON.'
}
$labels = @('リーグ戦①', 'リーグ戦②', 'リーグ戦③', '準決勝', '決勝戦')
$positions = @('先鋒', '次鋒', '中堅', '副将', '大将')
for ($ri = 0; $ri -lt 5; $ri++) {
    $round = $data.rounds[$ri]
    $slots = if ($ri -eq 4) { @(0, 1, 2, 3, 4) } else { @(0, 2, 4) }
    if ($round.label -ne $labels[$ri] -or [string]::IsNullOrWhiteSpace($round.title) -or
        @($round.poems).Count -ne $data.teamCount * $slots.Count) { throw "Invalid round: $ri" }
    for ($i = 0; $i -lt $round.poems.Count; $i++) {
        $poem = $round.poems[$i]
        if ($poem.number -ne $i + 1 -or $poem.position -ne $positions[$slots[$i % $slots.Count]]) {
            throw "Invalid poem number/order: $ri / $i"
        }
        foreach ($key in @('poem', 'team', 'author')) {
            if ([string]::IsNullOrWhiteSpace($poem.$key) -or $poem.$key -match '[\r\n]') {
                throw "Missing or multiline value: $ri / $i / $key"
            }
        }
    }
}

$inputZip = [IO.Compression.ZipFile]::OpenRead($templateFile)
try {
    $doc = Read-ZipXml $inputZip 'word/document.xml'
    $settingsXml = Read-ZipXml $inputZip 'word/settings.xml'
} finally { $inputZip.Dispose() }
$ns = New-NamespaceManager $doc
$body = $doc.SelectSingleNode('/w:document/w:body', $ns)
$tables = @($body.SelectNodes('w:tbl', $ns))
if ($tables.Count -ne 6) { throw 'Expected the supplied template with six list tables.' }
$headings = @()
foreach ($table in $tables) {
    $rows = $table.SelectNodes('w:tr', $ns)
    if ($rows.Count -ne 5) { throw 'Expected five rows per list table.' }
    foreach ($row in $rows) {
        if ($row.SelectNodes('w:tc', $ns).Count -ne 31) { throw 'Expected 30 poem columns plus labels.' }
    }
    if ((Get-Text $rows[0].LastChild) -ne 'No.' -or (Get-Text $rows[3].LastChild) -ne 'チーム名' -or
        (Get-Text $rows[4].LastChild) -ne '作　者') { throw 'Template table labels differ.' }
    $heading = $table.NextSibling
    if ($heading.LocalName -ne 'p' -or (Get-Text $heading) -notmatch '投句一覧（記名版）') {
        throw 'Expected the original floating table / heading arrangement.'
    }
    $headings += $heading
}
$section = $body.SelectSingleNode('w:sectPr', $ns)
if ($section.SelectSingleNode('w:textDirection', $ns).GetAttribute('val', $w) -ne 'tbRl') {
    throw 'Expected the vertical-writing template.'
}
# Source template and all opaque package parts remain intact; only data tables/headings are cloned.
foreach ($table in $tables) { [void]$body.RemoveChild($table) }
foreach ($heading in $headings) { [void]$body.RemoveChild($heading) }
$coverTitle = @($body.SelectNodes('w:p', $ns) | Where-Object { (Get-Text $_) -eq '関西俳句バトル2027' })
if ($coverTitle.Count -ne 1) { throw 'Template cover title differs.' }
Replace-Text $coverTitle[0] '関西俳句バトル2027' $data.competitionName
$listPages = 0
for ($ri = 0; $ri -lt 5; $ri++) {
    $round = $data.rounds[$ri]
    $pages = [int][Math]::Ceiling($round.poems.Count / 30.0)
    for ($page = 0; $page -lt $pages; $page++) {
        $table = $tables[$ri].CloneNode($true)
        $heading = $headings[$ri].CloneNode($true)
        $rows = $table.SelectNodes('w:tr', $ns)
        for ($slot = 0; $slot -lt 30; $slot++) {
            # XML columns are left-to-right: first poem belongs in the rightmost data column.
            $col = 29 - $slot
            $index = $page * 30 + $slot
            $poem = if ($index -lt $round.poems.Count) { $round.poems[$index] } else { $null }
            $cellValues = if ($poem) { @([string]$poem.number, '', $poem.poem, $poem.team, $poem.author) } else { @('', '', '', '', '') }
            for ($row = 0; $row -lt 5; $row++) {
                Set-CellText $rows[$row].SelectNodes('w:tc', $ns)[$col] $cellValues[$row]
            }
        }
        Replace-Text $heading '関西俳句バトル2027' $data.competitionName
        Replace-Text $heading '「」' ('「' + $round.title + '」')
        if ($ri -eq 4) { Replace-Text $heading '1/2' '' }
        if ($pages -gt 1) {
            $last = $heading.SelectNodes('.//w:t', $ns) | Select-Object -Last 1
            $last.InnerText += (' ' + ($page + 1) + '/' + $pages)
        }
        # Copied paragraphs must not retain duplicate editor IDs or stale pagination caches.
        foreach ($node in @($table, $heading)) {
            foreach ($p in $node.SelectNodes('.//w:p | self::w:p', $ns)) {
                $p.RemoveAttribute('paraId', 'http://schemas.microsoft.com/office/word/2010/wordml')
                $p.RemoveAttribute('textId', 'http://schemas.microsoft.com/office/word/2010/wordml')
            }
            foreach ($br in @($node.SelectNodes('.//w:lastRenderedPageBreak', $ns))) { [void]$br.ParentNode.RemoveChild($br) }
        }
        [void]$body.InsertBefore($table, $section)
        [void]$body.InsertBefore($heading, $section)
        $listPages++
    }
}
$settingsNs = New-NamespaceManager $settingsXml
$update = $settingsXml.SelectSingleNode('/w:settings/w:updateFields', $settingsNs)
if (!$update) {
    $update = $settingsXml.CreateElement('w', 'updateFields', $w)
    [void]$settingsXml.DocumentElement.AppendChild($update)
}
[void]$update.SetAttribute('val', $w, 'true')

[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($outputFile))
# Build beside the destination; publish the completed file only after all package writes succeed.
$staging = $outputFile + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
try {
    [IO.File]::Copy($templateFile, $staging, $false)
    $outputZip = [IO.Compression.ZipFile]::Open($staging, [IO.Compression.ZipArchiveMode]::Update)
    try {
        Write-ZipXml $outputZip 'word/document.xml' $doc
        Write-ZipXml $outputZip 'word/settings.xml' $settingsXml
    } finally { $outputZip.Dispose() }
    [IO.File]::Move($staging, $outputFile)
} finally {
    if ([IO.File]::Exists($staging)) { [IO.File]::Delete($staging) }
}
Write-Output "Created: $outputFile"
Write-Output "List tables: $listPages (30 poems per table). Open in Word and check pagination before PDF export."
