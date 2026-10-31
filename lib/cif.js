/*!
 * cif.js
 *
 * JavaScript CIF parser: https://github.com/gjbekker/cif-parsers
 * 
 * By Gert-Jan Bekker
 * License: MIT
 *   See https://github.com/gjbekker/cif-parsers/blob/master/LICENSE
 */

// pdbml

function PDBMLparser() {
  this.data = {};
}

PDBMLparser.prototype.parse = function(data) {
  var root = data.documentElement;
  var rootJS = this.data["data_"+root.getAttribute("datablockName")] = {}
  var category, catName, loopMode, cat, scat, skip, item, n;
  for (var i=0, j, k; i<root.childNodes.length; i++) {
    cat = root.childNodes[i];
    catName = cat.localName;
    if (! catName) continue;
    catName = catName.substring(0, catName.length-8);
    category = rootJS[catName] = {};
    loopMode = cat.childNodes.length > 3;
    n = 0;
    for (j=0; j<cat.childNodes.length; j++) {
      scat = cat.childNodes[j];
      if (! scat.localName) continue;
      skip = [];
      for (k=0; k<scat.attributes.length; k++) {
        item = scat.attributes.item(k);
        if (loopMode) {
          if (! (item.localName in category)) category[item.localName] = new Array(n);
          category[item.localName].push(item.nodeValue);
          skip.push(item.localName);
        }
        else category[item.localName] = [item.nodeValue];
      }
      for (k=0; k<scat.childNodes.length; k++) {
        item = scat.childNodes[k];
        if (! item.localName) continue;
        if (loopMode) {
          if (! (item.localName in category)) category[item.localName] = new Array(n);
          category[item.localName].push(item.textContent);
          skip.push(item.localName);
        }
        else category[item.localName] = [item.textContent];
      }
      if (loopMode) for (k in category) {if (skip.indexOf(k) == -1) category[k].push(null);}
      n++;
    }
  }
}

//registerPublic::loadPDBML
function loadPDBML(data, noCnT) {
  var parser = new PDBMLparser();
  parser.parse(data);

  if (noCnT) return parser.data;
  if (! window.__CIFDICT__) loadCIFdic();

  var func, e, e2, e3, i;
  for (e in parser.data) {
    for (e2 in parser.data[e]) {
      if (! (e2 in __CIFDICT__)) continue;
      for (e3 in parser.data[e][e2]) {
        if (! (e3 in __CIFDICT__[e2])) continue;
        func = __CIFDICT__[e2][e3];
        if (Array.isArray(parser.data[e][e2][e3])) {
          for (i=0; i<parser.data[e][e2][e3].length; i++) parser.data[e][e2][e3][i] = func.call(null, parser.data[e][e2][e3][i]);
        }
        else parser.data[e][e2][e3] = func.call(null, parser.data[e][e2][e3]);
      }
    }
  }
  return parser.data;
}

function partition(obj, splt) {
  var idx = obj.indexOf(splt);
  if (idx === -1) return [obj, ""];
  return [obj.slice(0, idx), obj.slice(idx + 1)];
}

// mmjson tree

//registerPublic::setupCIFTree
function setupCIFTree(target, jso, expandableTarget) {
  var point = target.pushNode("DIV");
  point.expandableTarget = expandableTarget;
  point.popup = target.parentNode; point.topNode = true;
  renderChildCIFTree(point, jso);
  if (point.childNodes.length == 1 && point.childNodes[0].childNodes[0].className.indexOf("optCat_p") != -1) point.childNodes[0].childNodes[0].onclick();
  return point;
}

function renderChildCIFTree(target, jso) {
  var item;
  var keys = Object.keys(jso);
  var table = null, row;
  if (jso[keys[0]] instanceof Array || "splice" in jso[keys[0]]) {
    var table = new drawTable(), row;
    if (! target.parentNode.showAll || (jso[keys[0]].length < 10000 && ! target.parentNode.liteRenderer)) table.tbl.setClass("dTO eqSpacedTbl");
    table.tbl.border = "1";
    table.tbl.style.width = "";
    row = table.addRowXH(keys);
    for (var i=0, j; i<(target.parentNode.showAll ? jso[keys[0]].length : Math.min(jso[keys[0]].length, 25)); i++) {
      row = table.addRow();
      for (j=0; j<keys.length; j++) {
        if (jso[keys[j]][i] instanceof Array) row.addCell(jso[keys[j]][i].toString());
        else row.addCell(jso[keys[j]][i]);
      }
    }
    target.pushNode(table.tbl);
    if (! target.parentNode.showAll && jso[keys[0]].length > 25) {
      row = target.pushNode("a", "Show all ("+jso[keys[0]].length+(jso[keys[0]].length > 2500 ? " rows, which will take some time to process and might cause your browser to become unresponsive. Alternatively, switch to flat file representation." : " rows")+")");
      row.targetObj = target; row.jso = jso; row.style.cursor = "pointer";
      row.onclick = function() {
        Clear(this.targetObj);
        this.targetObj.parentNode.showAll = true;
        renderChildCIFTree(this.targetObj, this.jso);
      };
    }
  }
  else {
    for (var i=0; i<keys.length; i++) {
      item = target.pushNode("DIV");
      item.plus = item.pushNode("a", "+");
      item.plus.setClass("optCat_p");
      item.name = item.pushNode("a", keys[i]);
      item.name.setClass("optCat_n");
      item.plus.onclick = item.name.onclick = expandCatTree;
      item.payload = jso[keys[i]];
      item.expandFunc = renderChildCIFTree;
    }
  }
}

// mmcif parser

function _loop(parserObj) {
  this.parserObj = parserObj;
  this.length = 0;
  this.refID = -1;
  this.refList = [];
  this.namesDefined = false;
}

_loop.prototype.addName = function(name) {
  var catName = partition(name, ".");
  
  var ref = this.parserObj.currentTarget[this.parserObj.currentTarget.length-2];
  if (catName[1]) {
    if (! (catName[0] in ref)) ref[catName[0]] = {};
    if (! (catName[1] in ref[catName[0]])) ref[catName[0]][catName[1]] = [];
    this.refList.push(ref[catName[0]][catName[1]]);
  }
  else {
    if (! (catName[0] in ref)) ref[catName[0]] = [];
    this.refList.push(ref[catName[0]]);
  }
  this.length = this.refList.length;
};

_loop.prototype.pushValue = function(value) {
  this.namesDefined = true;
  var target = this.nextTarget();
  if (value == "stop_") return this.stopPush();
  target.push(value);
};

_loop.prototype.nextTarget = function() {
  this.refID = (this.refID+1)%this.length;
  return this.refList[this.refID];
};

_loop.prototype.stopPush = function() {
  this.refID = -1;
};

function CIFparser() {
  this.data = {};
  this.currentTarget = null;
  this.loopPointer = null;
  this.selectGlobal();
  
  this.error = null; this.buffer = []; this.multi_line_mode = false;
}

CIFparser.prototype.parseLine = function(line, i) {
  var Z;
  try {
    Z = line.charAt(0);
    if (Z == "#") return;
    line = line.trim();
    if (Z == ";") {
      if (this.multi_line_mode) this.setDataValue(this.buffer.join("\n"));
      else this.buffer = [];
      this.multi_line_mode = ! this.multi_line_mode;
      line = line.substring(1).trim();
    }
    if (this.multi_line_mode) this.buffer.push(line);
    else this.processContent(this.specialSplit(line));
  }
  catch (e) {this.error = [line, i, e];}
}


CIFparser.prototype.parse = function(lines) {
  if (! Array.isArray(lines)) lines = lines.split("\n");
  for (var i=0; i<lines.length; i++) {
    if (this.error) break;
    this.parseLine(lines[i], i);
  }
  if (this.error) {
    console.error(`Error found in line ${this.error[1]}:`);
    console.error("  ", this.error[2]);
    console.log("  ", this.error[0]);
  }
};


CIFparser.prototype.parseGenerator = function(lineGenerator) {
  this.error = null;
  var buffer = [], multi_line_mode = false, Z, i;
  for (let line of lineGenerator) {
    if (this.error) break;
    this.parseLine(line, i);
    i++;
  }
}

CIFparser.prototype.specialSplit = function(content) {
  var output = [], quote = false, qtype, length = content.length, isWS;
  var start = 0, tokenHasContent = false;
  for (var i = 0; i < length; i++) {
    isWS = content[i] == " " || content[i] == "\t";
    if ((content[i] == "'" || content[i] == '"') && (((i == 0 || content[i-1] == " " || content[i-1] == "\t") && !quote) || ((i == length-1 || content[i+1] == " " || content[i+1] == "\t") && quote && content[i] == qtype))) {
      if (!quote) {
        if (tokenHasContent) output.push([content.slice(start, i), false]);
        quote = true;
        qtype = content[i];
        start = i + 1;
        tokenHasContent = true; 
      } 
      else {
        output.push([content.slice(start, i), true]);
        quote = false;
        tokenHasContent = false;
        start = i + 1;
      }
    } 
    else if (!quote && isWS) {
      if (tokenHasContent) {output.push([content.slice(start, i), false]); tokenHasContent = false;}
      start = i + 1;
    } 
    else if (!quote && content[i] == "#" && !tokenHasContent) break;
    else {
      if (!tokenHasContent) start = i;
      tokenHasContent = true;
    }
  }
  if (tokenHasContent) output.push([content.slice(start, length), quote]);

  return output;
};

CIFparser.prototype.processContent = function(content) {
  for (var i=0; i<content.length; i++) {
    if (content[i][0] == "global_" && ! content[i][0]) {
      this.loopPointer = null;
      this.selectGlobal();
    }
    else if (content[i][0].startsWith("data_") && ! content[i][1]) {
      this.loopPointer = null;
      this.selectData(content[i][0]);
    }
    else if (content[i][0].startsWith("save_") && ! content[i][1]) {
      this.loopPointer = null;
      if (content[i][0].slice(5).length) this.selectFrame(content[i][0]);
      else this.endFrame();
    }
    else if (content[i][0] == "loop_" && ! content[i][1]) this.loopPointer = new _loop(this);
    else if (content[i][0].charAt(0) == "_" && ! content[i][1] && this.dataSet != false) this.setDataName(content[i][0].slice(1));
    else {
      if (! this.loopPointer && this.dataSet) continue;
      this.setDataValue(content[i][0]);
    }
  }
};

CIFparser.prototype.setDataName = function(name) {
  if (this.loopPointer != null) {
    if (this.loopPointer.namesDefined) this.loopPointer = null;
    else return this.loopPointer.addName(name);
  }
  var name = partition(name, ".");
  this.currentTarget.pop();
  if (name[1]) {
    if (! (name[0] in this.currentTarget[this.currentTarget.length-1])) this.currentTarget[this.currentTarget.length-1][name[0]] = {};
    this.currentTarget[this.currentTarget.length-1][name[0]][name[1]] = "";
    this.currentTarget.push([this.currentTarget[this.currentTarget.length-1][name[0]], name[1]]);
  }
  else {
    this.currentTarget[this.currentTarget.length-1][name[0]] = "";
    this.currentTarget.push([this.currentTarget[this.currentTarget.length-1], name[0]]);
  }
  this.dataSet = false;
};

CIFparser.prototype.setDataValue = function(value) {
  if (this.loopPointer != null) this.loopPointer.pushValue(value);
  else {var tmp = this.currentTarget[this.currentTarget.length-1]; tmp[0][tmp[1]] = [value]; this.dataSet = true;}
};

CIFparser.prototype.selectGlobal = function() {this.currentTarget = [this.data, this.data, null];};

CIFparser.prototype.selectData = function(name) {
  if (! (name in this.data)) this.data[name] = {};
  this.currentTarget = [this.data, this.data[name], null];
};

CIFparser.prototype.selectFrame = function(name) {
  if (! (name in this.currentTarget[1])) this.currentTarget[1][name] = {};
  this.currentTarget = this.currentTarget.slice(0, 2); this.currentTarget.push(this.currentTarget[1][name]); this.currentTarget.push(null);
};

CIFparser.prototype.endData = function() {this.currentTarget = this.currentTarget.slice(0, 2);};

CIFparser.prototype.endFrame = function() {this.currentTarget = this.currentTarget.slice(0, 3);};

function parseCIFdictionary(data) {
  var ref = data[Object.keys(data)[0]], name, dic = {};
  for (var e in ref) {
    if (typeof ref[e] != "object" || Array.isArray(ref[e]) || ! ("item_type" in ref[e])) continue;
    name = partition(e.slice(6), ".");
    if (! (name[0] in dic)) dic[name[0]] = {};
    dic[name[0]][name[1]] = ref[e].item_type.code[0].trim()
  }
  return dic;
}

function loadCIFdic(dic, doReturn) {
  if (! dic || typeof dic == "string") {
    var dic = {};
    var request = new molmil_dep.CallRemote("GET");
    try {
      if (! window.cifDicLocJSON) throw 0;
      request.Send(cifDicLocJSON);
      dic = JSON.parse(request.request.responseText);
    }
    catch(e) {
      var request = new molmil_dep.CallRemote("GET");
      request.Send(cifDicLoc);
    
      var parser = new CIFparser();
      parser.parse(request.request.responseText);
      
      dic = parseCIFdictionary(dic);
    }
  }
    
  var typing = {}, e2;
  for (var e in dic) {
    for (e2 in dic[e]) {
      if (dic[e][e2] == "int" || dic[e][e2] == "positive_int") {
        if (! (e in typing)) typing[e] = {};
        typing[e][e2] = parseInt;
      }
      else if (dic[e][e2] == "float") {
        if (! (e in typing)) typing[e] = {};
        typing[e][e2] = parseFloat;
      }
      else if (dic[e][e2] == "int-range") {
        if (! (e in typing)) typing[e] = {};
        typing[e][e2] = parseIntRange;
      }
      else if (dic[e][e2] == "float-range") {
        if (! (e in typing)) typing[e] = {};
        typing[e][e2] = parseFloatRange;
      }
      else if (dic[e][e2] == "boolean") {
        if (! (e in typing)) typing[e] = {};
        typing[e][e2] = parseBoolean;
      }
    }
  }
  if (doReturn) return typing;
  __CIFDICT__ = typing;
}

function parseIntRange(inp) {
  try {
    var pos = inp.indexOf("-", 1);
    if (pos == -1) throw -1;
    return [parseInt(inp.substring(0, pos)), parseInt(inp.substring(pos+1))];
  }
  catch (e) {return [parseInt(inp)];}
}

function parseFloatRange(inp) {
  try {
    var pos = inp.indexOf("-", 1);
    if (pos == -1) throw -1;
    return [parseFloat(inp.substring(0, pos)), parseFloat(inp.substring(pos+1))];
  }
  catch (e) {return [parseFloat(inp)];}
}

function parseBoolean(inp) {
  return inp.toLowerCase() == "yes";
}

//registerPublic::loadCIF
function loadCIF(data, noCnT) {
  var parser = new CIFparser();
  parser.parse(data);
  if (parser.error !== undefined && parser.error != null) throw 0;
  
  if (noCnT) return parser.data;
  if (! window.__CIFDICT__) loadCIFdic();
  
  cleanJSON_withDict(parser.data);
  
  return parser.data;
}

function cleanJSON_withDict(data, cifdic) {
  cifdic = cifdic || window.__CIFDICT__;
  var e, e2, e3, i, val, func;
  for (e in data) {
    for (e2 in data[e]) {
      func = cifdic[e2] ? cifdic[e2] : null;
      for (e3 in data[e][e2]) {
        val = data[e][e2][e3];
        const hasFunc = func && (e3 in func);
        if (Array.isArray(val)) {
          for (i = 0; i < val.length; i++) {
            const raw = val[i];
            const item = (raw === "?" || raw === ".") ? null : raw;
            const processed = (item !== null && hasFunc) ? func[e3](item) : item;
            if (raw !== processed) val[i] = processed;
          }
        } 
        else {
          const item = (val === "?" || val === ".") ? null : val;
          data[e][e2][e3] = (item !== null && hasFunc) ? func[e3](item) : item;
        }
      }
    }
  }
  return data;
}

function cleanJSONcopy_withDict(data, cifdic) {
  cifdic = cifdic || __CIFDICT__;
  var e, e2, e3, i, val, func;
  const copy = {};

  for (e in data) {
    copy[e] = {};
    for (e2 in data[e]) {
      copy[e][e2] = {}
      func = cifdic[e2] ? cifdic[e2] : null;
      for (e3 in data[e][e2]) {
        val = data[e][e2][e3];
        const hasFunc = func && (e3 in func);
        if (Array.isArray(val)) {
          const next = copy[e][e2][e3] = new Array(data[e][e2][e3].length).fill("");
          for (i = 0; i < val.length; i++) {
            const item = (val[i] === "?" || val[i] === ".") ? null : val[i];
            next[i] = (item !== null && hasFunc) ? func[e3](item) : item;
          }
        }
        else {
          const item = (val === "?" || val === ".") ? null : val;
          copy[e][e2][e3] = (item !== null && hasFunc) ? func[e3](item) : item;
        }
      }
    }
  }
  return copy;
}

function countDUMP(data) {
  var outputN = 0;

  var dumpCat = function(v) {
    outputN++;
    var k, i, noi;
    noi = Object.keys(v); if (noi.length == 0) return;
    noi = v[noi[0]].length;
    if (noi == 0) return;
    if (noi == 1) {for (k2 in v) outputN++;}
    else {
      outputN++;
      for (k2 in v) outputN++;
      for (i=0; i<noi; i++) outputN++;
    }
    outputN++;
  }
  
  var dumpPart = function(part, skip) {
    var k;
    for (k in part) {
      if (typeof(part[k]) == "object" && ! Array.isArray(part[k])) {
        if (k.substring(0, 5) != "data_" && k.substring(0, 5) != "save_" && k.substring(0, 7) != "global_") dumpCat(part[k]);
        else {outputN++; dumpPart(part[k]);}
      }
    }
    outputN++;
  }
  dumpPart(data);
  
  return outputN;
}


//registerPublic::dumpCIF
function dumpCIF(data, settings) {
  settings = settings || {};
  var output = [];
  
  var cifStrCheck = new RegExp("[\\s\(\)]");
  
  var dumpStr = function(inp) {
    if (inp == null) return "?";
    if (typeof(inp) != "string") return inp+"";
    if (inp.indexOf("\n") !== -1) return "\n;" + inp + "\n;";
    if (cifStrCheck.test(inp)) return "'"+inp+"'";
    return inp;
  };
  
  var dumpCat = function(k, v) {
    if (! settings.omitHash) output.push("#\n");
    var k, i, noi, pad, tmp1 = "", tmp2 = [], j, k2;
    noi = Object.keys(v); if (noi.length == 0) return;
    noi = v[noi[0]].length;
    if (noi == 0 && ! settings.forceLoop) return "";
    if (noi == 1 && ! settings.forceLoop) {
      pad = 0
      for (k2 in v) if (k2.length > pad) pad = k2.length;
      pad += 3;
      for (k2 in v) output.push("_"+k+"."+k2.padEnd(pad)+dumpStr(v[k2][0], pad)+"\n");
    }
    else {
      output.push("loop_\n");
      pad = [];
      for (k2 in v) {
        output.push("_"+k+"."+k2+"\n");
        pad.push(0);
      }
      if (settings.splitLoop) output.push("#" + settings.splitLoop + "#\n");
      
      for (i=0; i<noi; i++) {
        j = 0;
        for (k2 in v) {
          tmp1 = dumpStr(v[k2][i]);
          if (tmp1.substring(0,2) != '\n;' && tmp1.length > pad[j]) pad[j] = tmp1.length;
          j++;
        }
      }
      
      for (j=0; j<pad.length; j++) pad[j]++;
      
      for (i=0; i<noi; i++) {
        j = 0;
        tmp1 = "";
        for (k2 in v) {
          tmp1 += dumpStr(v[k2][i]).padEnd(pad[j]);
          j++;
        }
        output.push(tmp1+"\n");
      }
    }
    if (output.length && output.slice(-1)[0].slice(-1) != "\n") output.push("\n");
  }
  
  var inner = true;
  var dumpPart = function(part, skip) {
    var k;
    for (k in part) {
      if (typeof(part[k]) == "object" && ! Array.isArray(part[k])) {
        if (k.substring(0, 5) != "data_" && k.substring(0, 5) != "save_" && k.substring(0, 7) != "global_") dumpCat(k, part[k], true);
        else {output.push(k+"\n"); dumpPart(part[k]); inner = false;}
      }
    }
    if (!(skip || ! inner)) output.push((settings.omitHash ? "" : "#")+"\n");
  }
  dumpPart(data);

  return output.join("");
}
